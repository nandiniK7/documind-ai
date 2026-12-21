"""Run: python -m unittest -v test_app (from backend). No model keys or network."""
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from docx import Document
from pypdf import PdfWriter
from pypdf.generic import DictionaryObject, NameObject, DecodedStreamObject
import app as service


class DocuMindTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.config = patch.multiple(service, POSTGRES=False, SQLITE_PATH=str(Path(self.temp.name)/"test.db"), OLLAMA="", CHAT_MODEL="", EMBED_MODEL="", SECURE_COOKIE=False)
        self.config.start()
        service.ATTEMPTS.clear()
        self.client = TestClient(service.app)
        self.client.__enter__()
        self.addCleanup(self.temp.cleanup)
        self.addCleanup(self.config.stop)
        self.addCleanup(self.client.__exit__,None,None,None)
        self.assertEqual(self.client.post("/api/signup",json={"email":"a@example.com","password":"test-password-42"}).status_code,201)

    def upload(self, name, data):
        response=self.client.post("/api/documents",files={"file":(name,data)})
        self.assertEqual(response.status_code,201,response.text)
        return response.json()

    def ask(self, question, **kwargs):
        response=self.client.post("/api/ask",json={"question":question,**kwargs})
        self.assertEqual(response.status_code,200,response.text)
        return response.json()

    def test_sample_and_citations(self):
        sample=self.client.post("/api/sample").json()
        self.assertGreater(sample["chunks"],0)
        answer=self.ask("How does document ingestion split text?")
        self.assertEqual(answer["mode"],"extractive")
        self.assertTrue(answer["citations"])
        self.assertIn("chunks",answer["answer"])
        self.assertEqual(answer["citations"][0]["document"],"DocuMind Research Guide.txt")
        self.assertTrue(answer["citations"][0]["location"].startswith("Section"))
        self.assertEqual(len(self.client.get("/api/history").json()),1)

    def test_unrelated_question_refuses(self):
        self.upload("ocean.txt",b"Blue whales migrate through oceans.")
        answer=self.ask("Who won the chess championship in Uruguay?")
        self.assertEqual(answer["mode"],"insufficient")
        self.assertEqual(answer["citations"],[])

    def test_isolation(self):
        doc=self.upload("one.txt",b"Project Falcon uses stainless steel.")
        with TestClient(service.app) as stranger:
            stranger.post("/api/signup",json={"email":"b@example.com","password":"test-password-42"})
            self.assertEqual(stranger.get("/api/documents").json(),[])
            self.assertEqual(stranger.delete("/api/documents/"+doc["id"]).status_code,404)
            answer=stranger.post("/api/ask",json={"question":"Project Falcon stainless steel", "document_ids":[doc["id"]]}).json()
            self.assertEqual(answer["mode"],"insufficient")
        self.assertEqual(len(self.client.get("/api/documents").json()),1)

    def test_scope_and_delete_history(self):
        a=self.upload("apple.txt",b"Apple orchards grow apples in abundance.")
        b=self.upload("cricket.txt",b"Cricket teams play matches with eleven players.")
        self.assertEqual(self.ask("How many cricket players?",document_ids=[a["id"]])["mode"],"insufficient")
        answer=self.ask("How many cricket players?",document_ids=[b["id"]])
        self.assertEqual(answer["citations"][0]["document"],"cricket.txt")
        self.assertEqual(self.client.delete("/api/documents/"+b["id"]).status_code,200)
        self.assertEqual(self.client.get("/api/history").json(),[])

    def test_logout_invalidates_token(self):
        token=self.client.cookies.get(service.COOKIE)
        self.assertEqual(self.client.get("/api/me").status_code,200)
        self.client.post("/api/logout")
        self.assertEqual(self.client.get("/api/me").status_code,401)
        self.client.cookies.set(service.COOKIE,token)
        self.assertEqual(self.client.get("/api/me").status_code,401)
        self.assertEqual(self.client.post("/api/login",json={"email":"a@example.com","password":"test-password-42"}).status_code,200)

    def test_docx_section(self):
        doc=Document();doc.add_paragraph("The Mars mission uses solar panels to generate electricity.")
        f=io.BytesIO();doc.save(f)
        self.upload("mission.docx",f.getvalue())
        result=self.ask("What generates electricity on the Mars mission?")
        self.assertEqual(result["citations"][0]["location"],"Section 1")

    def test_pdf_page_number(self):
        writer=PdfWriter()
        page=writer.add_blank_page(width=300,height=300)
        font=DictionaryObject({NameObject("/Type"):NameObject("/Font"),NameObject("/Subtype"):NameObject("/Type1"),NameObject("/BaseFont"):NameObject("/Helvetica")})
        page[NameObject("/Resources")]=DictionaryObject({NameObject("/Font"):DictionaryObject({NameObject("/F1"):writer._add_object(font)})})
        stream=DecodedStreamObject();stream.set_data(b"BT /F1 12 Tf 20 250 Td (A solar panel converts sunlight into electricity.) Tj ET")
        page[NameObject("/Contents")]=writer._add_object(stream)
        buf=io.BytesIO();writer.write(buf)
        self.upload("solar.pdf",buf.getvalue())
        result=self.ask("What converts sunlight into electricity?")
        self.assertEqual(result["citations"][0]["location"],"Page 1")

    def test_invalid_uploads(self):
        for name,body in [("empty.txt",b"   "),("fake.pdf",b"bad data"),("script.exe",b"hello"),("bad.txt",b"\xff")]:
            r=self.client.post("/api/documents",files={"file":(name,body)})
            self.assertEqual(r.status_code,422)
        self.assertEqual(self.client.get("/api/documents").json(),[])

    def test_optional_generation_fallback(self):
        self.client.post("/api/sample")
        r=self.ask("What is retrieval augmented generation?",generate=True)
        self.assertEqual(r["mode"],"extractive")
        self.assertIn("unavailable",r["notice"])

    def test_vectors(self):
        self.assertAlmostEqual(service.cosine(service.lexical_vector("solar panel"),service.lexical_vector("solar panel")),1.0,places=5)
        self.assertGreater(service.cosine(service.lexical_vector("solar panel"),service.lexical_vector("solar panel energy")),service.cosine(service.lexical_vector("solar panel"),service.lexical_vector("cricket sports")))

    def test_cross_origin_write_rejected(self):
        r=self.client.post("/api/sample",headers={"Origin":"https://untrusted.example"})
        self.assertEqual(r.status_code,403)

    def test_duplicate_signup(self):
        r=self.client.post("/api/signup",json={"email":"a@example.com","password":"another-password"})
        self.assertEqual(r.status_code,409)


if __name__=="__main__":
    unittest.main()
