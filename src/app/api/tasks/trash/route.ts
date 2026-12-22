import { z } from "zod";
import { TASK_ID } from "@/lib/tasks/types";
import { readJson } from "@/server/auth/http";
import { withUser } from "@/server/auth/session";
import { emptyTrash, MAX_TASKS } from "@/server/tasks";

const body = z.object({ ids: z.array(z.string().regex(TASK_ID)).min(1).max(MAX_TASKS) });

/** Never remove an unseen task that reached Trash on another device after confirmation. */
export const DELETE = withUser(async (user, req) => {
  const { ids } = await readJson(req, body);
  await emptyTrash(user.id, ids);
  return Response.json({ ok: true });
});
