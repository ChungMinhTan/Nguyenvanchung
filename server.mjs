import http from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {randomBytes,timingSafeEqual,createHash} from 'node:crypto'
import {handle} from './logic.js'
const password=process.env.TEACHER_PASSWORD
if(!password||password.length<12){console.error('Đặt TEACHER_PASSWORD tối thiểu 12 ký tự.');process.exit(1)}
const db=new DatabaseSync(process.env.DB_PATH||'thiviet.db')
db.exec('CREATE TABLE IF NOT EXISTS data(id INTEGER PRIMARY KEY, body TEXT)')
db.prepare('INSERT OR IGNORE INTO data VALUES(1,?)').run(JSON.stringify({groups:[],exams:[],work:[]}))
const html=readFileSync('index.html','utf8').replace('/*LOGIC*/',readFileSync('logic.js','utf8')).replace('const demo=true','const demo=false')
const sessions=new Map(),tries=new Map()
const hash=s=>createHash('sha256').update(s).digest()
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY')
 if(req.url==='/'&&req.method==='GET'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);return}
 res.setHeader('Content-Type','application/json; charset=utf-8')
 try{
 if(req.url!=='/api'||req.method!=='POST'||req.headers['content-type']!=='application/json'||req.headers['sec-fetch-site']==='cross-site')throw Error('Yêu cầu không hợp lệ.')
 let raw='';req.setEncoding('utf8')
 for await(const chunk of req){raw+=chunk;if(raw.length>1500000)throw Error('Bài quá dài.')}
 const {action,p}=JSON.parse(raw)
 const sid=req.headers.cookie?.match(/(?:^|; )tv=([a-f0-9]+)/)?.[1]
 if(action==='login'){
 const ip=req.socket.remoteAddress
 const recent=(tries.get(ip)||[]).filter(t=>Date.now()-t<60000)
 if(recent.length>=10)throw Error('Vui lòng thử lại sau một phút.')
 tries.set(ip,[...recent,Date.now()])
 if(!timingSafeEqual(hash(String(p.password)),hash(password)))throw Error('Mật khẩu chưa đúng.')
 const token=randomBytes(32).toString('hex');sessions.set(token,Date.now()+28800000)
 res.setHeader('Set-Cookie','tv='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800'+(process.env.SECURE_COOKIE==='1'?'; Secure':''))
 res.end('{}');return
 }
 if(action==='logout'){sessions.delete(sid);res.end('{}');return}
 db.exec('BEGIN IMMEDIATE')
 try{
 const state=JSON.parse(db.prepare('SELECT body FROM data WHERE id=1').get().body)
 const value=handle(state,action,p,sessions.get(sid)>Date.now())
 db.prepare('UPDATE data SET body=? WHERE id=1').run(JSON.stringify(state))
 db.exec('COMMIT');res.end(JSON.stringify(value))
 }catch(e){db.exec('ROLLBACK');throw e}
 }catch(e){res.statusCode=400;res.end(JSON.stringify({error:e.message}))}
}).listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('ThiViệt đang chạy trên cổng '+(process.env.PORT||3000)))
