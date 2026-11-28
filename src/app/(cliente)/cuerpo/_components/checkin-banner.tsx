import Link from "next/link";
import type { CheckinReminder } from "@/lib/logic/body";

const cls =
  "flex w-full flex-col gap-0.5 rounded-[18px] border border-body/40 bg-body/10 px-4 py-3 text-left text-ink hover:bg-body/15";

const MODE_PARAM = { weight: "peso", measures: "medidas", all: "todo" } as const;

/** Aviso de seguimiento (peso y medidas). Con `onOpen` abre el formulario; si no, enlaza a Cuerpo. */
export function CheckinBanner({ reminder, onOpen }: { reminder: CheckinReminder; onOpen?: () => void }) {
  if (!reminder) return null;
  const body = (
    <>
      <b className="text-[17px] text-body">{reminder.title}</b>
      <span className="text-[15px] text-muted-foreground">{reminder.text} Pulsa para hacerlo.</span>
    </>
  );
  return onOpen ? (
    <button type="button" className={cls} onClick={onOpen}>
      {body}
    </button>
  ) : (
    <Link href={`/cuerpo?registrar=${MODE_PARAM[reminder.mode]}`} className={cls}>
      {body}
    </Link>
  );
}
