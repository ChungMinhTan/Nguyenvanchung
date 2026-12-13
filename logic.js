const uid=()=>crypto.randomUUID(), pin=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>n.toString(16).padStart(2,'0')).join('').toUpperCase()
function check(ok,msg){if(!ok)throw Error(msg)}
function status(e){return e.closed?'Đã đóng':Date.now()<e.start?'Sắp mở':Date.now()>=e.end?'Đã đóng':'Đang mở'}
function grade(a,e){
 let total=0,pending=false
 e.q.forEach((q,i)=>{
 if(q.type==='essay'){if(a.marks[i]==null)pending=true;else total+=a.marks[i]}
 else if(correct(q,a.answers[i]))total++
 })
 a.score=Number((10*total/e.q.length).toFixed(2));a.pending=pending
}
function correct(q,v){const norm=s=>String(s??'').trim().toLowerCase().replaceAll(',','.');return norm(v)!==''&&norm(v)===norm(q.key)}
function handle(db,action,p,teacher){
 const now=Date.now()
 for(const a of db.work){
 if(!a.done&&now>=a.limit){a.done=a.limit;grade(a,db.exams.find(e=>e.id===a.eid))}
 }
 const exam=db.exams.find(e=>e.id===p.id)
 if(action==='enter'){
 const e=db.exams.find(e=>e.code===p.code.trim().toUpperCase())
 check(e,'Mã đề chưa đúng.')
 const student=db.groups.find(g=>g.id===e.group).members.find(m=>m.pin===p.pin.trim().toUpperCase())
 check(student,'Mã cá nhân chưa đúng hoặc khác lớp.')
 const old=db.work.find(a=>a.eid===e.id&&a.sid===student.id)
 if(old)return {token:old.token}
 check(status(e)==='Đang mở','Đề chưa mở hoặc đã đóng.')
 if(!p.begin)return {title:e.title,name:student.name,n:e.q.length,minutes:e.minutes,end:e.end}
 const order=e.q.map((_,i)=>i)
 if(e.mix)for(let i=order.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
 const a={id:uid(),token:uid(),eid:e.id,sid:student.id,name:student.name,answers:{},marks:{},order,start:now,limit:Math.min(e.end,now+60000*e.minutes),rev:0}
 db.work.push(a);return {token:a.token}
 }
 if(['read','save','finish'].includes(action)){
 const a=db.work.find(a=>a.token===p.token);check(a,'Phiên làm bài không hợp lệ.')
 const e=db.exams.find(e=>e.id===a.eid)
 if(action!=='read'&&!a.done){
 check(p.rev===a.rev,'Bài đang mở ở cửa sổ khác. Tải lại để đồng bộ.')
 const answers={}
 for(let i=0;i<e.q.length;i++)if(typeof p.answers[i]==='string')answers[i]=p.answers[i].slice(0,5000)
 a.answers=answers;a.rev++
 if(action==='finish'){a.done=now;grade(a,e)}
 }
 const review=a.done&&status(e)==='Đã đóng'
 return {a,now,title:e.title,review:!!review,q:e.q.map(q=>review?q:{text:q.text,type:q.type,options:q.options})}
 }
 check(teacher,'Vui lòng đăng nhập giáo viên.')
 if(action==='group'){
 const names=p.names.split('\n').map(n=>n.trim()).filter(Boolean)
 check(p.title.trim()&&names.length&&names.length<=200,'Nhập tên lớp và từ 1 đến 200 học sinh.')
 const g={id:uid(),title:p.title.trim(),members:[]}
 check(!db.groups.some(v=>v.title===g.title),'Tên lớp đã tồn tại.')
 g.members=names.map(name=>({name,id:uid(),pin:pin()}));db.groups.push(g)
 }
 if(action==='add'){
 const g=db.groups.find(g=>g.id===p.id);check(g&&p.name.trim(),'Nhập họ tên.')
 g.members.push({id:uid(),name:p.name.trim(),pin:pin()})
 }
 if(action==='publish'){
 check(db.groups.some(g=>g.id===p.group)&&p.title.trim(),'Chọn lớp và nhập tên đề.')
 check(Number.isInteger(p.minutes)&&p.minutes>=1&&p.minutes<=300&&p.end>p.start&&p.end>now&&Number.isFinite(p.start)&&Number.isFinite(p.end),'Kiểm tra thời gian mở, đóng và thời lượng.')
 check(p.q.length>0&&p.q.length<=100,'Đề cần từ 1 đến 100 câu.')
 for(const q of p.q){
 check(q.text.trim()&&['choice','tf','short','essay'].includes(q.type),'Kiểm tra nội dung câu hỏi.')
 if(q.type==='choice'||q.type==='tf')check(q.options.length===(q.type==='tf'?2:4)&&q.options.every(v=>v.trim())&&q.options[q.key],'Điền đủ phương án và chọn đáp án.')
 if(q.type==='short')check(q.key.trim(),'Nhập đáp án ngắn.')
 }
 const e={id:uid(),title:p.title.trim(),group:p.group,start:p.start,end:p.end,minutes:p.minutes,mix:!!p.mix,q:p.q,code:pin().slice(0,8)}
 db.exams.unshift(e)
 }
 if(action==='close'){
 check(exam,'Không tìm thấy đề.');exam.closed=true
 for(const a of db.work.filter(a=>a.eid===exam.id&&!a.done)){a.done=now;grade(a,exam)}
 }
 if(action==='mark'){
 const a=db.work.find(a=>a.id===p.id);check(a?.done,'Chưa có bài nộp.')
 const e=db.exams.find(e=>e.id===a.eid)
 e.q.forEach((q,i)=>{if(q.type==='essay'){const v=p.marks[i];check(typeof v==='number'&&v>=0&&v<=1,'Chấm mỗi câu từ 0 đến 1.');a.marks[i]=v}})
 a.note=String(p.note).slice(0,2000);grade(a,e)
 }
 return db
}
export {handle}
