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
        self.config = patch.multiple(service, POSTGRES=False, SQLITE_PATH=str(Path(self.temp.name)/"test.db"), OLLAMA="", CHAT_MODEL="", EMBED_MODEL="", SECURE_COOKIE=False, CLOUD_PROVIDER="", GATEWAY_KEY="", GEMINI_KEY="", CLOUD_CHAT_MODEL="", CLOUD_EMBED_MODEL="")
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

    def test_cloud_opt_in_and_provider_metadata(self):
        with patch.multiple(service,CLOUD_PROVIDER="vercel",GATEWAY_KEY="test-key-not-a-secret",CLOUD_CHAT_MODEL="test-chat",CLOUD_EMBED_MODEL="test-embed"):
            with patch.object(service,"cloud_post") as provider:
                baseline=self.upload("local.txt",b"Solar arrays generate power.")
                self.assertFalse(baseline["semantic_indexed"])
                provider.assert_not_called()
                provider.side_effect=[
                    {"data":[{"index":0,"embedding":[1.0,0.0]}]},
                    {"data":[{"index":0,"embedding":[1.0,0.0]}]},
                    {"model":"test-chat","choices":[{"message":{"content":'{"answer":"Solar arrays generate power. [1]","citations":[1]}'}}]}
                ]
                r=self.client.post("/api/documents?semantic=true",files={"file":("cloud.txt",b"Solar arrays generate power.")})
                self.assertEqual(r.status_code,201)
                self.assertTrue(r.json()["semantic_indexed"])
                doc=r.json()["id"]
                evidence=self.ask("What generates power?",document_ids=[doc])
                self.assertFalse(evidence["semantic_used"])
                self.assertEqual(provider.call_count,1)
                result=self.ask("What generates power?",document_ids=[doc],generate=True)
                self.assertEqual(result["mode"],"generated")
                self.assertEqual(result["model"],"test-chat")
                self.assertTrue(result["semantic_used"])
                self.assertEqual(result["grounded"],None)
                self.assertEqual(provider.call_count,3)
                self.assertEqual(result["citations"][0]["document"],"cloud.txt")

    def test_invalid_model_citation_falls_back(self):
        self.upload("solar.txt",b"Solar cells generate electricity.")
        response={"choices":[{"message":{"content":'{"answer":"Invented fact [9]","citations":[9]}'}}]}
        with patch.multiple(service,CLOUD_PROVIDER="vercel",GATEWAY_KEY="test-key",CLOUD_CHAT_MODEL="test"):
            with patch.object(service,"cloud_post",return_value=response):
                r=self.ask("What generates electricity?",generate=True)
                self.assertEqual(r["mode"],"extractive")
                self.assertNotIn("Invented fact",r["answer"])

    def test_model_refusal_when_passage_not_sufficient(self):
        self.upload("solar.txt",b"Solar cells generate electricity.")
        response={"model":"test","choices":[{"message":{"content":'{"answer":"Insufficient evidence","citations":[]}'}}]}
        with patch.multiple(service,CLOUD_PROVIDER="vercel",GATEWAY_KEY="test-key",CLOUD_CHAT_MODEL="test"):
            with patch.object(service,"cloud_post",return_value=response):
                r=self.ask("How much electricity do solar cells generate?",generate=True)
                self.assertEqual(r["mode"],"insufficient")
                self.assertEqual(r["citations"],[])
                self.assertEqual(r["provider"],"vercel")

    def test_persistent_model_quota(self):
        with patch.multiple(service,GLOBAL_MODEL_LIMIT=2,USER_MODEL_LIMIT=1):
            self.assertTrue(service.reserve_model_call("a"))
            self.assertFalse(service.reserve_model_call("a"))
            self.assertTrue(service.reserve_model_call("b"))
            self.assertFalse(service.reserve_model_call("c"))

    def test_no_external_model_if_no_relevant_scope(self):
        doc=self.upload("other.txt",b"Project Atlas uses concrete.")
        with patch.multiple(service,CLOUD_PROVIDER="vercel",GATEWAY_KEY="test-key",CLOUD_CHAT_MODEL="test",CLOUD_EMBED_MODEL="test-embed"):
            with patch.object(service,"cloud_post") as provider:
                r=self.ask("Uruguay chess winner?",document_ids=[doc["id"]],generate=True)
                self.assertEqual(r["mode"],"insufficient")
                provider.assert_not_called()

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
