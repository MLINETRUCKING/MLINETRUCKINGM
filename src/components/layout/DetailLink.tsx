import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";

const cls = "ml-2 inline-flex items-center gap-0.5 rounded-[8px] bg-accent px-1.5 py-0.5 text-[11px] text-muted-foreground hover:text-foreground";

export function DriverLink({ id }: { id: string }) {
  return (
    <Link to="/drivers/$id" params={{ id }} className={cls}>
      Open <ArrowUpRight className="size-3" />
    </Link>
  );
}

export function UnitLink({ kind, id }: { kind: "truck" | "trailer"; id: string }) {
  return (
    <Link to="/fleet/$kind/$id" params={{ kind, id }} search={{ tab: kind }} className={cls}>
      Open <ArrowUpRight className="size-3" />
    </Link>
  );
}
