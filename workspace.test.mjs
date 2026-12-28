import {readFileSync} from 'node:fs'
import {createHash, randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
const src = readFileSync('lib/workspace.js','utf8').replace(/^import .*$/gm,'').replace('export async function','async function')
const users=new Map(),posts=[{id:1,title:'legacy',authorId:1}]
let client={}
const cookies=async()=>({get:k=>({value:client[k]}),set:(k,v,opts)=>{assert(opts.httpOnly);assert.equal(opts.sameSite,'strict');client[k]=v}})
const same=(v,w)=>Object.entries(w).every(([k,f])=>v[k]===f)
const prisma={
 user:{upsert:({where})=>{if(!users.has(where.email)) users.set(where.email,{id:users.size+2});return users.get(where.email)},findUnique:({where})=>users.get(where.email)},
 post:{findMany:({where})=>posts.filter(p=>same(p,where)),create:({data})=>{const p={id:posts.length+1,...data};posts.push(p);return p},
 updateMany:({where,data})=>{const p=posts.find(p=>same(p,where));if(p) Object.assign(p,data);return {count:+!!p}},
 deleteMany:({where})=>{const i=posts.findIndex(p=>same(p,where));if(i>=0)posts.splice(i,1);return {count:+(i>=0)}}}
}
const handle=Function('cookies','prisma','randomBytes','createHash',src+';return handle')(cookies,prisma,randomBytes,createHash)
function run(method,id,body,site='same-origin'){
 return handle(new Request('http://localhost/api',{method,headers:{'Content-Type':'application/json','Sec-Fetch-Site':site},body:body&&JSON.stringify(body)}),{params:Promise.resolve({id})})
}
const data={title:'test',content:'task',authorId:1}
const list=async()=> (await run('GET')).json()
assert.deepEqual(await list(),[])
assert.equal((await run('POST',null,{})).status,400)
assert.equal((await run('POST',null,data,'cross-site')).status,403)
assert.equal((await run('POST',null,data)).status,201)
assert.equal((await list()).length,1)
const a=client;client={}
assert.deepEqual(await list(),[])
await run('POST',null,data)
for(const id of [1,2]){
 assert.equal((await run('PUT',id,data)).status,404)
 assert.equal((await run('DELETE',id)).status,404)
}
client=a
assert.equal((await run('PUT',2,{...data,completed:true})).status,200)
assert.equal((await list())[0].completed,true)
assert.equal((await run('DELETE',2)).status,200)
assert.deepEqual(await list(),[])
assert.equal(posts[0].title,'legacy')
console.log('Pass: isolated task CRUD with mocked database and cookie jar')
