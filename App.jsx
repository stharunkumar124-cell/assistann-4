import React, {useEffect, useRef, useState} from 'react';
import {BookOpen, Bot, FileText, UploadCloud, LogOut, Trash2, Send, Sparkles, ShieldCheck, MessageCircle, Menu, X, GraduationCap, Plus, PanelLeft, FileUp} from 'lucide-react';
import api from './api';

const NOT_FOUND = 'Not Found in Uploaded PDF';
function App(){
  const [token,setToken]=useState(localStorage.getItem('study_token'));
  const [user,setUser]=useState(null);
  const [authMode,setAuthMode]=useState('login');
  const [auth,setAuth]=useState({name:'',email:'',password:''});
  const [docs,setDocs]=useState([]);
  const [selected,setSelected]=useState(null);
  const [provider,setProvider]=useState('openai');
  const [messages,setMessages]=useState([]);
  const [question,setQuestion]=useState('');
  const [busy,setBusy]=useState(false);
  const [uploading,setUploading]=useState(false);
  const [error,setError]=useState('');
  const [mobileOpen,setMobileOpen]=useState(false);
  const [drag,setDrag]=useState(false);
  const endRef=useRef(null);
  useEffect(()=>{if(token){loadMe();loadDocs();}},[token]);
  useEffect(()=>{endRef.current?.scrollIntoView({behavior:'smooth'});},[messages]);
  async function loadMe(){try{const r=await api.get('/me');setUser(r.data);}catch{logout();}}
  async function loadDocs(){try{const r=await api.get('/documents');setDocs(r.data);if(!selected&&r.data.length)setSelected(r.data[0]);}catch(e){setError(errMsg(e));}}
  useEffect(()=>{if(selected&&token){api.get('/history',{params:{document_id:selected.id}}).then(r=>setMessages(r.data)).catch(()=>setMessages([]));}},[selected?.id,token]);
  function logout(){localStorage.removeItem('study_token');setToken(null);setUser(null);setDocs([]);setSelected(null);setMessages([]);}
  function errMsg(e){return e?.userMessage || e?.response?.data?.error || e.message || 'Something went wrong.';}
  async function submitAuth(e){e.preventDefault();setError('');try{const endpoint=authMode==='login'?'/auth/login':'/auth/register';const r=await api.post(endpoint,auth);localStorage.setItem('study_token',r.data.token);setToken(r.data.token);setUser(r.data.user);}catch(e){setError(errMsg(e));}}
  async function upload(file){if(!file)return;if(file.type!=='application/pdf'&&!file.name.toLowerCase().endsWith('.pdf')){setError('Please upload a PDF file.');return;}setUploading(true);setError('');const form=new FormData();form.append('file',file);try{const r=await api.post('/documents',form,{headers:{'Content-Type':'multipart/form-data'}});setDocs(prev=>[r.data,...prev]);setSelected(r.data);setMessages([]);}catch(e){setError(errMsg(e));}finally{setUploading(false);}}
  async function removeDoc(doc){if(!confirm(`Delete "${doc.filename}" and its chat history?`))return;try{await api.delete(`/documents/${doc.id}`);const next=docs.filter(d=>d.id!==doc.id);setDocs(next);if(selected?.id===doc.id){setSelected(next[0]||null);setMessages([]);}}catch(e){setError(errMsg(e));}}
  async function send(){if(!question.trim()||!selected||busy)return;const q=question.trim();setQuestion('');setMessages(m=>[...m,{role:'user',content:q,temporary:true}]);setBusy(true);setError('');try{const r=await api.post('/chat',{question:q,document_id:selected.id,provider});setMessages(m=>[...m.filter(x=>!x.temporary),{role:'user',content:q},{role:'assistant',content:r.data.answer,model:r.data.model,sources:r.data.sources}]);}catch(e){setMessages(m=>m.filter(x=>!x.temporary));setError(errMsg(e));setQuestion(q);}finally{setBusy(false);}}
  if(!token)return <AuthScreen mode={authMode} setMode={setAuthMode} auth={auth} setAuth={setAuth} submit={submitAuth} error={error}/>;
  return <div className="app-shell">
    <aside className={`sidebar ${mobileOpen?'open':''}`}>
      <div className="brand"><div className="brand-icon"><GraduationCap size={22}/></div><div><b>StudySpace</b><span>AI LEARNING HUB</span></div><button className="icon-btn mobile-close" onClick={()=>setMobileOpen(false)}><X/></button></div>
      <div className="side-label">WORKSPACE</div>
      <button className="nav-item active"><PanelLeft size={17}/> My Library</button>
      <div className="side-row"><span className="side-label">YOUR DOCUMENTS</span><span className="count">{docs.length}</span></div>
      <div className="doc-list">
        {docs.map(d=><div className={`doc-item ${selected?.id===d.id?'chosen':''}`} key={d.id}><button onClick={()=>{setSelected(d);setMobileOpen(false);}}><FileText size={16}/><span>{d.filename}</span></button><button className="tiny-delete" title="Delete PDF" onClick={()=>removeDoc(d)}><Trash2 size={14}/></button></div>)}
        {!docs.length&&<p className="empty-side">Your PDFs will appear here.</p>}
      </div>
      <label className="upload-side"><Plus size={17}/> Add a PDF<input type="file" accept="application/pdf,.pdf" hidden onChange={e=>upload(e.target.files?.[0])}/></label>
      <div className="sidebar-bottom"><div className="user-card"><div className="avatar">{(user?.name||'S').slice(0,1).toUpperCase()}</div><div className="user-meta"><b>{user?.name||'Student'}</b><span>{user?.email||'Signed in'}</span></div><button className="icon-btn" onClick={logout} title="Sign out"><LogOut size={17}/></button></div></div>
    </aside>
    <main className="main">
      <header className="topbar"><button className="icon-btn menu-btn" onClick={()=>setMobileOpen(true)}><Menu/></button><div className="breadcrumb">Workspace <span>/</span> <b>{selected?.filename||'My Library'}</b></div><div className="top-right"><span className="secure"><ShieldCheck size={15}/> Private workspace</span><div className="avatar small">{(user?.name||'S').slice(0,1).toUpperCase()}</div></div></header>
      <section className="content">
        {!selected?<div className="welcome-wrap"><div className="welcome-orb"><Sparkles size={30}/></div><p className="eyebrow">YOUR PERSONAL AI STUDY PARTNER</p><h1>Learn smarter.<br/><span>One PDF at a time.</span></h1><p className="welcome-sub">Upload your study material and ask questions. StudySpace answers only from your PDF, with page references.</p><label className={`dropzone ${drag?'dragging':''}`} onDragOver={e=>{e.preventDefault();setDrag(true);}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);upload(e.dataTransfer.files?.[0]);}}><UploadCloud size={28}/><b>{uploading?'Uploading your PDF…':'Drop your PDF here'}</b><span>or click to browse · PDF up to 15 MB</span><input type="file" accept="application/pdf,.pdf" hidden onChange={e=>upload(e.target.files?.[0])}/></label><div className="feature-row"><div><ShieldCheck/><b>PDF-grounded</b><span>No outside answers</span></div><div><BookOpen/><b>Page citations</b><span>Know where it came from</span></div><div><Bot/><b>Two AI models</b><span>OpenAI + Gemini</span></div></div></div>
        :<><div className="chat-heading"><div><p className="eyebrow">DOCUMENT STUDY ROOM</p><h1>{selected.filename}</h1><p>{selected.page_count} pages · Your private PDF workspace</p></div><label className="change-pdf"><FileUp size={16}/> Upload another<input type="file" accept="application/pdf,.pdf" hidden onChange={e=>upload(e.target.files?.[0])}/></label></div>
          <div className="chat-card"><div className="chat-toolbar"><div className="bot-title"><div className="bot-avatar"><Bot size={19}/></div><div><b>PDF Study Assistant</b><span><i/> Ready to answer from this PDF</span></div></div><div className="model-select"><span>MODEL</span><select value={provider} onChange={e=>setProvider(e.target.value)}><option value="openai">OpenAI</option><option value="gemini">Google Gemini</option></select></div></div>
            <div className="messages">{messages.length===0?<div className="chat-empty"><div className="empty-icon"><MessageCircle size={24}/></div><h3>Ask your PDF anything</h3><p>I’ll search this document and answer only when I can find supporting information.</p><div className="suggestions">{['Summarize the main topic','What are the key points?','Explain the first chapter'].map(s=><button key={s} onClick={()=>setQuestion(s)}>{s}<span>↗</span></button>)}</div></div>:messages.map((m,i)=><div className={`message ${m.role}`} key={m.id||i}><div className="message-avatar">{m.role==='assistant'?<Bot size={16}/>:<span>{(user?.name||'S').slice(0,1).toUpperCase()}</span>}</div><div className="message-body"><div className="message-label">{m.role==='assistant'?'STUDY ASSISTANT':'YOU'}</div><div className={`bubble ${m.content===NOT_FOUND?'not-found':''}`}>{m.content}</div>{m.sources?.length>0&&<div className="sources">Sources: {[...new Set(m.sources.map(s=>s.page))].map(p=><span key={p}>Page {p}</span>)}</div>}</div></div>)}{busy&&<div className="message assistant"><div className="message-avatar"><Bot size={16}/></div><div className="typing"><i/><i/><i/> Searching your PDF…</div></div>}<div ref={endRef}/></div>
            <div className="composer-wrap"><div className="composer"><textarea value={question} onChange={e=>setQuestion(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send();}}} placeholder="Ask a question about this PDF…" rows="1"/><button className="send-btn" disabled={!question.trim()||busy} onClick={send}><Send size={17}/></button></div><div className="composer-note"><ShieldCheck size={13}/> Answers are restricted to the selected PDF · Enter to send</div></div>
          </div></>}
        {error&&<div className="toast-error"><span>{error}</span><button onClick={()=>setError('')}>×</button></div>}
        <footer className="footer">StudySpace AI <span>·</span> Learn with confidence, grounded in your materials.</footer>
      </section>
    </main>
  </div>;
}
function AuthScreen({mode,setMode,auth,setAuth,submit,error}){
 return <div className="auth-page"><div className="auth-glow one"/><div className="auth-glow two"/><div className="auth-card"><div className="brand auth-brand"><div className="brand-icon"><GraduationCap size={22}/></div><div><b>StudySpace</b><span>AI LEARNING HUB</span></div></div><div className="auth-welcome"><div className="welcome-orb small-orb"><Sparkles size={20}/></div><p className="eyebrow">YOUR PERSONAL AI STUDY PARTNER</p><h1>{mode==='login'?'Welcome back.':'Start learning smarter.'}</h1><p>Chat with your PDFs. Get answers grounded in your study material.</p></div><form onSubmit={submit}>{mode==='register'&&<label>Full name<input required value={auth.name} onChange={e=>setAuth({...auth,name:e.target.value})} placeholder="Your name"/></label>}<label>Email address<input type="email" required value={auth.email} onChange={e=>setAuth({...auth,email:e.target.value})} placeholder="you@example.com"/></label><label>Password<input type="password" minLength="8" required value={auth.password} onChange={e=>setAuth({...auth,password:e.target.value})} placeholder="At least 8 characters"/></label>{error&&<div className="form-error">{error}</div>}<button className="primary-btn" type="submit">{mode==='login'?'Sign in':'Create account'} <span>→</span></button></form><p className="switch-auth">{mode==='login'?"New to StudySpace?":"Already have an account?"} <button onClick={()=>setMode(mode==='login'?'register':'login')}>{mode==='login'?'Create account':'Sign in'}</button></p><div className="auth-security"><ShieldCheck size={14}/> Your documents stay private to your account</div></div><div className="auth-caption">STUDYSPACE AI <span>·</span> POWERED BY YOUR MATERIALS</div></div>
}
export default App;
