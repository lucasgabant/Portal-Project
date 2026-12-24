import { createClient } from 'npm:@supabase/supabase-js@2.49.4'

const headers = {
  'Access-Control-Allow-Origin': 'https://lucasgabant.github.io',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store'
}
const reply = (data: object, status = 200) => Response.json(data, { headers, status })

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers })
  if (req.method !== 'POST') return reply({error:'POST required'},405)
  try {
    const token = req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
    if (!token) return reply({error:'Sign in again.'},401)
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      {auth:{persistSession:false,autoRefreshToken:false}})
    const {data:{user},error} = await admin.auth.getUser(token)
    if (error || !user) return reply({error:'Sign in again.'},401)
    const input = await req.json()
    const address = String(input.email || '').trim().toLowerCase()
    const name = String(input.name || '').trim()
    const course_ids = input.courses
    if (!Array.isArray(course_ids) || !course_ids.length || course_ids.length>100 ||
      !course_ids.every(Number.isSafeInteger) || address.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || name.length>150)
      return reply({error:'Check the email and selected courses.'},400)
    const args = {actor:user.id,address,course_ids}
    const lookup = await admin.rpc('portal_enrollment_target',args)
    if (lookup.error) return reply({error:'Check the account type and course permissions.'},403)
    let student = lookup.data
    const isNew = !student
    let invite: string | undefined
    if (!student) {
      if (!name) return reply({error:'Enter the full name to register a new student.'},400)
      const redirectTo = 'https://lucasgabant.github.io/Portal-Project/portalaluno.html'
      const mail = await admin.auth.admin.inviteUserByEmail(address,{data:{name},redirectTo})
      if (!mail.error) {
        student = mail.data.user.id
      } else {
        // Keep the existing manual invitation only for explicit mail delivery failures.
        // Never issue an activation token for an existing identity.
        if (!['email_address_invalid','email_address_not_authorized','over_email_send_rate_limit','email_send_failed'].includes(mail.error.code || '')
          && !/email address .*is invalid|email address not authorized|error sending (invite|invitation|confirmation) email|email rate limit exceeded/i.test(mail.error.message))
          return reply({error:'Invitation failed. Check the email and try again.'},409)
        const retry = await admin.rpc('portal_enrollment_target',args)
        if (retry.error || retry.data) return reply({error:'Check the student account before retrying.'},409)
        const result = await admin.auth.admin.generateLink({type:'invite',email:address,options:{data:{name},redirectTo}})
        if (result.error || !result.data.properties.hashed_token)
          return reply({error:'Could not create a private invitation. Check the student account.'},409)
        student = result.data.user.id
        invite = result.data.properties.hashed_token
      }
    }
    const saved = await admin.rpc('portal_enroll',{...args,student,full_name:isNew ? name : null})
    if (saved.error) {
      if (isNew) {
        const check = await admin.from('users').select('id').eq('user_id',student).maybeSingle()
        if (!check.error && !check.data) await admin.auth.admin.deleteUser(student)
      }
      return reply({error:'Could not save the enrollment. Refresh and check the course list.'},409)
    }
    return reply({student,invite,delivery:!isNew ? 'existing' : invite ? 'manual' : 'email'})
  } catch {
    return reply({error:'Unable to confirm registration. Check your students before retrying.'},500)
  }
})
