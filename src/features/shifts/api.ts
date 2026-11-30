import { ApiError } from "../../integrations/client";
import type { EntryHistory } from "../../integrations/extended-api";
import { allPages, items, page, request } from "../clinic/api";
import type { Shift, ShiftInput } from "../clinic/types";
async function ownShifts(signal?: AbortSignal): Promise<Shift[]> {
  // Some deployments expose a session-scoped endpoint directly.
  try {
    return items<Shift>(
      await request("/doctors/me/shifts", "GET", undefined, signal),
    );
  } catch (error) {
    // The published API instead validates :id as a UUID, so "me" can be
    // rejected with 400 or 404. Never fall back after authorization errors.
    if (
      !(error instanceof ApiError) ||
      ![400, 404].includes(error.status)
    ) {
      throw error;
    }
  }

  // The history endpoint resolves the clinical doctor ID on the server
  // from the authenticated account, even when the two UUIDs differ.
  const history = page<EntryHistory>(
    await request("/doctors/me/entries?page=1&pageSize=1", "GET", undefined, signal),
  );
  const doctorId = history.items[0]?.doctor?.id;
  if (typeof doctorId !== "string" || !doctorId) {
    throw new ApiError(
      409,
      "DOCTOR_ID_UNAVAILABLE",
      "Não foi possível identificar seu vínculo médico para consultar os plantões. Se você ainda não possui atendimentos vinculados, solicite à administração a consulta da sua escala.",
    );
  }
  const shifts = await allPages<Shift>(
    "/doctors/" + encodeURIComponent(doctorId) + "/shifts",
    signal,
  );
  if (shifts.some((shift) => shift.doctorId !== doctorId)) {
    throw new ApiError(502, "BAD_RESPONSE", "A API retornou plantões de outro vínculo médico.");
  }
  return shifts;
}

export const shiftsApi = {
  list: (own: boolean, signal?: AbortSignal) =>
    own ? ownShifts(signal) : allPages<Shift>("/admin/shifts", signal),
  save: (doctorId: string, input: ShiftInput, id?: string) =>
    request(
      "/doctors/" +
        encodeURIComponent(doctorId) +
        "/shifts" +
        (id ? "/" + encodeURIComponent(id) : ""),
      id ? "PATCH" : "POST",
      input,
    ),
  cancel: (shift: Shift) =>
    request(
      "/doctors/" +
        encodeURIComponent(shift.doctorId) +
        "/shifts/" +
        encodeURIComponent(shift.id),
      "PATCH",
      { availabilityStatus: "INDISPONIVEL" },
    ),
};
