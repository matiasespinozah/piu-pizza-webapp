import { connection } from "next/server"
import { redirect } from "next/navigation"

import { homeForRole } from "@/lib/auth/permissions"
import { readStaffSession } from "@/server/auth/session"

export const instant = false

export default async function AdminEstablishmentsPage() {
  await connection()
  const session = await readStaffSession()
  if (!session) redirect("/admin/login")
  redirect(homeForRole(session.role))
}
