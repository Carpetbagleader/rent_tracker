"use server";

import { revalidatePath } from "next/cache";
import { failure, success, type ActionState } from "@/lib/action-state";
import { wouldRemoveLastOwner } from "@/lib/auth/access";
import { db } from "@/lib/db";
import { formId } from "@/lib/data/ownership";
import { requireAccess } from "@/lib/data/portfolio";
import { inviteSchema, memberRoleSchema, parseForm } from "@/lib/validation";

// Only owners manage members. Every action re-checks that and scopes to the owner's portfolio.

export async function inviteMember(_: ActionState, formData: FormData): Promise<ActionState> {
  const { portfolioId } = await requireAccess("owner");
  const parsed = parseForm(inviteSchema, formData);
  if (!parsed.ok) return failure(parsed.errors, formData);
  const { email, role } = parsed.data;
  const existing = await db.membership.findFirst({ where: { portfolioId, user: { email } } });
  if (existing) return failure({ email: "That person is already a member" }, formData);
  await db.invite.upsert({
    where: { portfolioId_email: { portfolioId, email } },
    create: { portfolioId, email, role },
    update: { role, acceptedAt: null },
  });
  revalidatePath("/members");
  return success(`Invited ${email}. They can sign in with Google now.`);
}

export async function revokeInvite(formData: FormData): Promise<void> {
  const { portfolioId } = await requireAccess("owner");
  await db.invite.deleteMany({ where: { id: formId(formData), portfolioId, acceptedAt: null } });
  revalidatePath("/members");
}

export async function changeMemberRole(_: ActionState, formData: FormData): Promise<ActionState> {
  const { portfolioId } = await requireAccess("owner");
  const parsed = parseForm(memberRoleSchema, formData);
  if (!parsed.ok) return failure(parsed.errors, formData);
  const members = await db.membership.findMany({ where: { portfolioId } });
  if (!members.some((m) => m.id === parsed.data.id)) return failure({ _form: "Member not found" });
  if (wouldRemoveLastOwner(members, parsed.data.id, parsed.data.role)) {
    return failure({ _form: "There must always be at least one owner." });
  }
  await db.membership.update({ where: { id: parsed.data.id }, data: { role: parsed.data.role } });
  revalidatePath("/", "layout");
  return success("Role updated");
}

export async function removeMember(formData: FormData): Promise<void> {
  const { portfolioId } = await requireAccess("owner");
  const id = formId(formData);
  const members = await db.membership.findMany({ where: { portfolioId } });
  const target = members.find((m) => m.id === id);
  if (!target || wouldRemoveLastOwner(members, id, null)) return;
  const { email } = await db.user.findUniqueOrThrow({ where: { id: target.userId } });
  await db.$transaction([
    db.membership.delete({ where: { id } }),
    // Also drop their old invite, so they don't get straight back in on next sign-in.
    db.invite.deleteMany({ where: { portfolioId, email } }),
  ]);
  revalidatePath("/members");
}
