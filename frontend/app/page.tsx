'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, FileText, Plus, UploadCloud, ArrowUpRight, Search, MessageSquare, BarChart3, LogOut, Trash2, Check, ChevronRight, Menu, X, Sparkles, Database, ShieldCheck, LoaderCircle } from 'lucide-react';

type Doc = {id:string; name:string; kind:string; size:number; chunks:number; semantic_chunks:number; created:string};
type Citation = {id:number; document_id:string; document:string; location:string; quote:string; score:number};
type Answer = {answer:string; citations:Citation[]; mode:'extractive'|'generated'|'insufficient'; grounded:boolean|null; retrieved:number; notice?:string; model?:string; provider?:string; semantic_used?:boolean; latency_ms?:number};
type History = {id:string; question:string; result:Answer; created:string};
type Health = {ok:boolean; storage:string; generation_configured:boolean; semantic_configured:boolean; cloud_configured?:boolean; chat_model?:string|null; embedding_model?:string|null};

async function request<T>(path:string, init?:RequestInit):Promise<T> {
  const response = await fetch('/api'+path, {...init, credentials:'same-origin',
    headers: init?.body instanceof FormData ? init.headers : {'Content-Type':'application/json',...init?.headers}});
  if (!response.ok) {
    const body = await response.json().catch(()=>({}));
    throw new Error(typeof body.detail === 'string' ? body.detail : 'The request could not be completed. Try again.');
  }
  return response.json();
}
const formatBytes = (n:number) => n<1024 ? n+' B' : Math.round(n/1024)+' KB';
const date = (value:string) => new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric'});
const label = (mode:Answer['mode']) => mode==='generated' ? 'Model-generated' : mode==='insufficient' ? 'Insufficient evidence' : 'Extractive evidence';

export default function Page() {
  const [account,setAccount]=useState<string|null>(null);
  const [ready,setReady]=useState(false);
  const [signup,setSignup]=useState(false);
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [docs,setDocs]=useState<Doc[]>([]);
  const [selected,setSelected]=useState<string[]>([]);
  const [history,setHistory]=useState<History[]>([]);
  const [health,setHealth]=useState<Health|null>(null);
  const [question,setQuestion]=useState('');
  const [answer,setAnswer]=useState<Answer|null>(null);
  const [lastQuestion,setLastQuestion]=useState('');
  const [generate,setGenerate]=useState(false);
  const [screen,setScreen]=useState<'research'|'library'|'insights'>('research');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState('');
  const [menu,setMenu]=useState(false);
  const uploadRef=useRef<HTMLInputElement>(null);
  const refresh=useCallback(async()=>{
    const [d,h]=await Promise.all([request<Doc[]>('/documents'),request<History[]>('/history')]);
    setDocs(d);setHistory(h);setSelected(previous=>previous.filter(id=>d.some(doc=>doc.id===id)));
  },[]);
  useEffect(()=>{
    request<Health>('/health').then(setHealth).catch(()=>setHealth(null));
    request<{email:string}>('/me').then(async u=>{setAccount(u.email);await refresh();}).catch(()=>{}).finally(()=>setReady(true));
  },[refresh]);
  async function run(action:string, fn:()=>Promise<void>) {
    if(busy)return;
    setBusy(action);setError('');
    try{await fn();}catch(e){setError(e instanceof Error?e.message:'Something went wrong.');}finally{setBusy('');}
  }
  async function authenticate(event:React.FormEvent) {
    event.preventDefault();
    await run('auth',async()=>{
      const u=await request<{email:string}>(signup?'/signup':'/login',{method:'POST',body:JSON.stringify({email,password})});
      setAccount(u.email);setPassword('');await refresh();
    });
  }
  async function upload(file:File) {
    if(file.size>8*1024*1024){setError('File must be 8 MB or smaller.');return;}
    await run('upload',async()=>{
      const form=new FormData();form.append('file',file);
      const semantic=!!health?.cloud_configured && generate && !!health.semantic_configured;
      if(semantic && !window.confirm('Send the text of this public/non-sensitive document to the configured cloud embedding provider?'))return;
      await request('/documents?semantic='+semantic,{method:'POST',body:form});await refresh();setScreen('research');
    });
    if(uploadRef.current)uploadRef.current.value='';
  }
  async function sample(){
    await run('sample',async()=>{await request('/sample?semantic='+!!(generate && health?.semantic_configured),{method:'POST'});await refresh();setScreen('research');});
  }
  async function ask(event?:React.FormEvent, prompt?:string){
    event?.preventDefault();
    const q=(prompt??question).trim();
    if(q.length<3)return;
    await run('ask',async()=>{
      const result=await request<Answer>('/ask',{method:'POST',body:JSON.stringify({question:q,document_ids:selected,generate})});
      setLastQuestion(q);setAnswer(result);setQuestion('');await refresh();setScreen('research');
    });
  }
  async function remove(doc:Doc){
    if(!window.confirm('Delete '+doc.name+'? Saved question history will also be cleared to remove retained quotations.'))return;
    await run('delete',async()=>{await request('/documents/'+doc.id,{method:'DELETE'});setAnswer(null);await refresh();});
  }
  async function logout(){
    await run('logout',async()=>{await request('/logout',{method:'POST'});setAccount(null);setGenerate(false);setDocs([]);setHistory([]);setSelected([]);setAnswer(null);setLastQuestion('');setQuestion('');});
  }
  const covered=history.filter(h=>h.result.citations.length>0).length;
  const citations=history.reduce((n,h)=>n+h.result.citations.length,0);
  const chunks=docs.reduce((n,d)=>n+d.chunks,0);
  const currentDocs=selected.length?docs.filter(d=>selected.includes(d.id)):docs;
  const nav=(next:typeof screen)=>{setScreen(next);setMenu(false);};
  if(!ready)return <main className="loading"><LoaderCircle className="spin"/><p>Opening your workspace…</p></main>;
  if(!account)return <main className="auth">
    <section className="auth-brand">
      <div className="brand light"><span className="logo"><BookOpen size={23}/></span> DocuMind</div>
      <div className="auth-copy"><div className="eyebrow">DOCUMENT INTELLIGENCE</div><h1>Find the answers.<br/>Keep the evidence.</h1><p>Turn long documents into a private, searchable research workspace. Ask better questions and see where every answer comes from.</p>
      <div className="auth-evidence"><div className="source-icon"><FileText size={24}/></div><div><strong>Traceable research</strong><small>Passage-level citations · No invented sources</small></div><Check size={20}/></div></div>
      <span className="auth-footer">Private by design · PDF · DOCX · TXT · MD</span>
    </section>
    <section className="auth-form"><div className="auth-box"><div className="mobile-brand brand"><span className="logo"><BookOpen size={20}/></span> DocuMind</div><h2>{signup?'Create your workspace':'Welcome back'}</h2><p>{signup?'Start researching with your own documents.':'Sign in to your research workspace.'}</p>
      <form onSubmit={authenticate}><label>Email<input type="email" placeholder="name@example.com" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label>Password<input type="password" placeholder="At least 10 characters" autoComplete={signup?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)} minLength={10} required/></label>
      {error&&<div role="alert" className="error">{error}</div>}<button className="primary wide" disabled={!!busy}>{busy?<LoaderCircle className="spin" size={18}/>:signup?'Create account':'Sign in'}<ChevronRight size={18}/></button></form>
      <p className="switch">{signup?'Already have an account?':'New here?'} <button onClick={()=>{setSignup(!signup);setError('');}}>{signup?'Sign in':'Create an account'}</button></p><div className="privacy"><ShieldCheck size={18}/> Use public or non-sensitive documents in this portfolio demo.</div>
    </div></section>
  </main>;
  return <div className="shell">
    <aside className={'sidebar '+(menu?'open':'')}>
      <div className="brand"><span className="logo"><BookOpen size={21}/></span><div>DocuMind<small>Research workspace</small></div><button className="close-menu icon" onClick={()=>setMenu(false)} aria-label="Close navigation"><X/></button></div>
      <button className="new-chat" onClick={()=>{setAnswer(null);setLastQuestion('');setQuestion('');nav('research');}}><Plus size={18}/> New question</button>
      <div className="nav-label">WORKSPACE</div>
      <nav aria-label="Main navigation">
        <button className={screen==='research'?'active':''} onClick={()=>nav('research')}><MessageSquare size={18}/> Research</button>
        <button className={screen==='library'?'active':''} onClick={()=>nav('library')}><FileText size={18}/> Library <span>{docs.length}</span></button>
        <button className={screen==='insights'?'active':''} onClick={()=>nav('insights')}><BarChart3 size={18}/> Insights</button>
      </nav>
      <div className="nav-label">RECENT QUESTIONS</div>
      <div className="recent">{history.length?history.slice(0,10).map(h=><button key={h.id} title={h.question} onClick={()=>{setLastQuestion(h.question);setAnswer(h.result);nav('research');}}><MessageSquare size={14}/><span>{h.question}</span></button>):<p>No questions yet.</p>}</div>
      <div className="sidebar-footer"><div className="avatar">{account[0].toUpperCase()}</div><div className="account"><strong>{account.split('@')[0]}</strong><small>{account}</small></div><button className="icon" onClick={logout} disabled={!!busy} aria-label="Sign out" title="Sign out"><LogOut size={18}/></button></div>
    </aside>
    {menu&&<button className="overlay" aria-label="Close navigation" onClick={()=>setMenu(false)}/>}
    <main className="workspace">
      <header className="topbar"><div className="crumb"><button className="icon mobile-menu" onClick={()=>setMenu(true)} aria-label="Open navigation"><Menu/></button><span>Workspace</span><ChevronRight size={16}/><strong>{screen[0].toUpperCase()+screen.slice(1)}</strong></div><div className="status"><i/> {health?.generation_configured?'Model configured':'Evidence mode'}</div><button className="secondary header-upload" disabled={!!busy} onClick={()=>uploadRef.current?.click()}><UploadCloud size={17}/> Upload document</button></header>
      <input ref={uploadRef} type="file" accept=".pdf,.docx,.txt,.md" hidden onChange={e=>{if(e.target.files?.[0])void upload(e.target.files[0]);}}/>
      {error&&<div role="alert" className="error banner">{error}<button className="icon" onClick={()=>setError('')} aria-label="Dismiss error"><X size={16}/></button></div>}
      {busy&&<div className="busy" role="status"><LoaderCircle size={15} className="spin"/> {busy==='ask'?'Searching evidence…':busy==='upload'?'Indexing document…':'Working…'}</div>}
      {screen==='research'&&<div className="research-layout">
        <section className="research">
          {!answer?<div className="welcome"><span className="welcome-icon"><Search size={29}/></span><div className="eyebrow">YOUR RESEARCH ASSISTANT</div><h1>What would you like<br className="desktop-break"/> to understand?</h1><p>Ask a question about your documents. DocuMind finds relevant passages and presents traceable evidence.</p>
            {!docs.length?<div className="first-doc"><UploadCloud size={30}/><strong>Add your first document</strong><p>PDF, DOCX, TXT or Markdown · up to 8 MB</p><button className="primary" disabled={!!busy} onClick={()=>uploadRef.current?.click()}>Upload a document</button><button className="text-button" disabled={!!busy} onClick={sample}>Try a sample document <ArrowUpRight size={15}/></button></div>:<div className="suggestions"><span>TRY A QUESTION</span>{['What are the main ideas?','How does retrieval work?','What does this document say about data privacy?'].map(q=><button key={q} disabled={!!busy} onClick={()=>ask(undefined,q)}>{q}<ArrowUpRight size={15}/></button>)}</div>}
          </div>:<div className="answer-view"><div className="question"><span className="question-avatar">You</span><h2>{lastQuestion}</h2></div><article className="answer"><div className="answer-heading"><span className="logo"><BookOpen size={18}/></span><strong>DocuMind</strong><span className={'mode '+answer.mode}>{label(answer.mode)}</span></div><p className="answer-text">{answer.answer}</p>{answer.notice&&<div className="notice">{answer.notice}</div>}{answer.mode==='generated'&&<div className="notice">{answer.model ? answer.model+' · ' : ''}Model-generated answer; verify claims against the source quotations.</div>}<div className="answer-footer"><span>{answer.citations.length} cited passages · {answer.retrieved} retrieved{answer.semantic_used?' · Hybrid retrieval':''}{typeof answer.latency_ms==='number'?' · '+(answer.latency_ms/1000).toFixed(1)+'s':''}</span><button className="text-button" onClick={()=>navigator.clipboard.writeText(answer.answer).catch(()=>setError('Clipboard access unavailable.'))}>Copy answer</button></div></article></div>}
          <div className="composer-wrap"><form className="composer" onSubmit={ask}><div className="composer-top"><span><Database size={15}/> {selected.length?'Selected documents':'All documents'} · {currentDocs.length}</span>{health?.generation_configured&&<label className="generate"><input type="checkbox" checked={generate} onChange={e=>{if(!e.target.checked){setGenerate(false);return;} if(!health?.cloud_configured||window.confirm("Cloud AI sends questions, retrieved excerpts, and (with separate upload confirmation) new document text to the configured provider. Only use public or non-sensitive documents. Enable cloud AI?"))setGenerate(true);}}/> Generate with model</label>}</div><textarea aria-label="Ask a question" placeholder="Ask anything about your documents…" value={question} onChange={e=>setQuestion(e.target.value)} maxLength={1000} rows={2}/><div className="composer-bottom"><small>{generate?'Questions and retrieved evidence sent to configured model. New uploads can be semantically indexed.':'Answers use retrieved evidence, not live web search.'}</small><button className="primary send" disabled={!!busy||question.trim().length<3||!docs.length} type="submit"><span>Ask</span><ArrowUpRight size={18}/></button></div></form><p className="footnote">Verify important claims against the original document.</p></div>
        </section>
        <aside className="sources"><div className="panel-head"><h2><FileText size={18}/> Sources</h2><span>{answer?.citations.length??0}</span></div>
          {answer?.citations.length?<div className="citation-list">{answer.citations.map(c=><div className="citation" key={c.id}><div className="cite-heading"><span>{c.id}</span><strong>{c.document}</strong></div><small>{c.location}</small><blockquote>{c.quote}</blockquote><div className="score">Retrieval score {c.score.toFixed(2)} · not a probability</div></div>)}</div>:<div className="panel-empty"><BookOpen size={24}/><p>Citations will appear here when relevant evidence is found.</p></div>}
          <div className="panel-head doc-head"><h2>Search scope</h2><button className="text-button" onClick={()=>setSelected([])}>All</button></div>
          <p className="panel-hint">Choose documents to narrow your search. None selected searches all.</p>
          <div className="scope-list">{docs.length?docs.map(d=><label key={d.id} className="scope"><input type="checkbox" checked={selected.includes(d.id)} onChange={e=>setSelected(prev=>e.target.checked?[...prev,d.id]:prev.filter(id=>id!==d.id))}/><FileText size={16}/><span>{d.name}</span></label>):<p>No indexed documents yet.</p>}</div>
        </aside>
      </div>}
      {screen==='library'&&<div className="content-page"><div className="page-heading"><div><div className="eyebrow">KNOWLEDGE BASE</div><h1>Your document library</h1><p>Manage and search your personal collection.</p></div><button className="primary" disabled={!!busy} onClick={()=>uploadRef.current?.click()}><Plus size={19}/> Add document</button></div>
        <div className="metrics"><div><span>Documents</span><strong>{docs.length}<small> / 12</small></strong></div><div><span>Indexed passages</span><strong>{chunks}</strong></div><div><span>Index mode</span><strong className="small-stat">{health?.semantic_configured?'Hybrid configured':'Lexical vectors'}</strong></div></div>
        {docs.length?<div className="document-table"><div className="doc-row table-heading"><span>DOCUMENT</span><span>PASSAGES</span><span>ADDED</span><span>ACTIONS</span></div>{docs.map(d=><div className="doc-row" key={d.id}><div className="doc-name"><span className="file-icon"><FileText size={22}/></span><div><strong>{d.name}</strong><small>{d.kind.toUpperCase()} · {formatBytes(d.size)}{d.semantic_chunks?' · Semantic indexed':''}</small></div></div><span>{d.chunks}</span><span>{date(d.created)}</span><div className="doc-actions"><button className="icon" aria-label={'Research '+d.name} title="Research document" onClick={()=>{setSelected([d.id]);setAnswer(null);nav('research');}}><Search size={18}/></button><button className="icon danger" disabled={!!busy} title="Delete document" aria-label={'Delete '+d.name} onClick={()=>remove(d)}><Trash2 size={18}/></button></div></div>)}</div>:<div className="empty-library"><FileText size={36}/><h2>No documents yet</h2><p>Upload your first file or explore a sample.</p><button className="primary" disabled={!!busy} onClick={()=>uploadRef.current?.click()}>Upload document</button><button className="text-button" disabled={!!busy} onClick={sample}>Load sample</button></div>}
      </div>}
      {screen==='insights'&&<div className="content-page"><div className="page-heading"><div><div className="eyebrow">RETRIEVAL ANALYTICS</div><h1>Research insights</h1><p>Operational metrics from your last {history.length} saved questions.</p></div>{history.length>0&&<button className="secondary" disabled={!!busy} onClick={()=>{if(window.confirm('Clear all saved questions?'))void run('clear',async()=>{await request('/history',{method:'DELETE'});setAnswer(null);await refresh();});}}><Trash2 size={16}/> Clear history</button>}</div>
        <div className="metrics four"><div><span>Questions</span><strong>{history.length}</strong></div><div><span>Evidence coverage</span><strong>{history.length?Math.round(covered/history.length*100):0}%</strong></div><div><span>Insufficient evidence</span><strong>{history.length-covered}</strong></div><div><span>Citations returned</span><strong>{citations}</strong></div></div>
        <div className="insight-grid"><div className="chart-card"><h2>Evidence coverage</h2><p>Questions with at least one citation, not measured answer accuracy.</p><div className="bar"><div style={{width:(history.length?covered/history.length*100:0)+'%'}}/></div><div className="bar-label"><span>{covered} with evidence</span><span>{history.length-covered} without evidence</span></div></div><div className="chart-card"><h2>Pipeline configuration</h2><div className="pipeline"><span><Check size={15}/> Text extraction</span><span><Check size={15}/> Scoped retrieval</span><span><Check size={15}/> Citation extraction</span><span>{health?.semantic_configured?(health.embedding_model||'Configured'):'Not configured'} · Semantic model</span><span>{health?.generation_configured?(health.chat_model||'Configured'):'Not configured'} · Chat model</span><span>{health?.storage??'API status unavailable'} · Storage</span></div></div></div>
        <div className="document-table"><div className="history-heading"><h2>Recent retrievals</h2><p>Open an answer to audit its citations.</p></div>{history.map(h=><button className="history-row" key={h.id} onClick={()=>{setLastQuestion(h.question);setAnswer(h.result);nav('research');}}><span>{h.question}</span><span className={'mode '+h.result.mode}>{label(h.result.mode)}</span><span>{h.result.citations.length} citations</span><ChevronRight size={16}/></button>)}</div>
      </div>}
    </main>
  </div>;
}
