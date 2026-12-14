import { Suspense } from "react";
import { ActionForm, ConfirmButton, SelectField, TextField } from "@/components/forms";
import { Badge, Empty, Loading, Section, options } from "@/components/ui";
import { ROLE_LABELS, ROLES } from "@/lib/constants";
import { formatDate } from "@/lib/dates";
import { db } from "@/lib/db";
import { requireAccess } from "@/lib/data/portfolio";
import { changeMemberRole, inviteMember, removeMember, revokeInvite } from "./actions";

export default function MembersPage() {
  return (
    <>
      <h1 className="page-title">Members</h1>
      <p className="mb-4 max-w-3xl text-sm text-slate-600">
        Invite family by the Gmail (Google) address they&apos;ll sign in with. Google confirms the
        address, so only that person can accept. Viewers can look; editors can change data; owners
        can also manage members.
      </p>
      <Suspense fallback={<Loading />}>
        <MembersContent />
      </Suspense>
    </>
  );
}

async function MembersContent() {
  const me = await requireAccess("owner");
  const [members, invites] = await Promise.all([
    db.membership.findMany({
      where: { portfolioId: me.portfolioId },
      include: { user: true },
      orderBy: { createdAt: "asc" },
    }),
    db.invite.findMany({
      where: { portfolioId: me.portfolioId, acceptedAt: null },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const roleOptions = options(ROLES, ROLE_LABELS);

  return (
    <>
      <Section title="Invite someone">
        <ActionForm action={inviteMember} submitLabel="Send invite">
          <TextField name="email" label="Their Gmail address" type="email" required />
          <SelectField name="role" label="Role" options={roleOptions} defaultValue="viewer" />
        </ActionForm>
      </Section>

      <Section title="Pending invites">
        {invites.length === 0 ? (
          <Empty>No pending invites.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table max-w-2xl">
              <tbody>
                {invites.map((i) => (
                  <tr key={i.id}>
                    <td>{i.email}</td>
                    <td>{ROLE_LABELS[i.role as keyof typeof ROLE_LABELS] ?? i.role}</td>
                    <td>invited {formatDate(i.createdAt)}</td>
                    <td className="text-right">
                      <ConfirmButton
                        action={revokeInvite}
                        fields={{ id: i.id }}
                        label="Revoke"
                        confirm={`Revoke the invite for ${i.email}?`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Members">
        <div className="space-y-3">
          {members.map((m) => (
            <div key={m.id} className="card flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="font-medium">
                  {m.user.name ?? m.user.email}{" "}
                  {m.userId === me.userId && <Badge tone="green">you</Badge>}
                </div>
                <div className="text-xs text-slate-500">{m.user.email}</div>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <ActionForm
                  action={changeMemberRole}
                  submitLabel="Change role"
                  className="flex items-end gap-2"
                >
                  <input type="hidden" name="id" value={m.id} />
                  <SelectField
                    name="role"
                    label="Role"
                    options={roleOptions}
                    defaultValue={m.role}
                  />
                </ActionForm>
                <ConfirmButton
                  action={removeMember}
                  fields={{ id: m.id }}
                  label="Remove"
                  confirm={`Remove ${m.user.email}? They'll lose access right away.`}
                />
              </div>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}
