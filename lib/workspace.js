import { createHash, randomBytes } from "node:crypto"
import { cookies } from "next/headers"
import prisma from "@/lib/prisma"

// Existing unscoped rows are retained. Never infer ownership from a sequential id.
async function workspace(create) {
  const jar = await cookies()
  const token = jar.get("task_workspace")?.value
  const valid = /^[A-Za-z0-9_-]{43}$/.test(token || "")
  if (!valid && !create) return null
  const secret = valid ? token : randomBytes(32).toString("base64url")
  const email = createHash("sha256").update(secret).digest("hex") + "@workspace.invalid"
  const user = create
    ? await prisma.user.upsert({where:{email}, create:{name:"Browser workspace",email},update:{}})
    : await prisma.user.findUnique({where:{email}})
  if (!valid) jar.set("task_workspace", secret, {
    path:"/", httpOnly:true, sameSite:"strict", secure:process.env.NODE_ENV==="production", maxAge:31536000
  })
  return user?.id ?? null
}

const reply = (data, status=200) => Response.json(data, {
  status, headers:{"Cache-Control":"private, no-store"}
})
const missing = () => reply({error:"Task not found"},404)

export async function handle(request, context) {
  try {
    const method = request.method
    if (method !== "GET" && request.headers.get("sec-fetch-site") === "cross-site")
      return reply({error:"Use this site to update tasks"},403)
    if (method === "GET") {
      const authorId = await workspace(false)
      return reply(authorId ? await prisma.post.findMany({
        where:{authorId},orderBy:{id:"desc"},
        select:{id:true,title:true,content:true,completed:true}
      }) : [])
    }
    const id = Number((await context?.params)?.id)
    if (method!=="POST" && (!Number.isSafeInteger(id)||id<1||id>2147483647)) return missing()
    let data
    if (method !== "DELETE") {
      if (!request.headers.get("content-type")?.startsWith("application/json"))
        return reply({error:"JSON required"},415)
      const body = await request.json().catch(()=>null)
      if (typeof body?.title!=="string" || !body.title.trim() || body.title.length>200 ||
          typeof body.content!=="string" || !body.content.trim() || body.content.length>10000)
        return reply({error:"Enter a task name and description within the size limits."},400)
      data={title:body.title.trim(),content:body.content.trim()}
      if(typeof body.completed==="boolean") data.completed=body.completed
    }
    const authorId=await workspace(method==="POST")
    if(!authorId) return missing()
    if(method==="POST") return reply(await prisma.post.create({data:{...data,authorId}}),201)
    const where={id,authorId}
    const result = method==="DELETE"
      ? await prisma.post.deleteMany({where})
      : await prisma.post.updateMany({where,data})
    return result.count===1 ? reply({ok:true}) : missing()
  } catch {
    return reply({error:"Task storage unavailable. Please retry."},503)
  }
}
