import { cn } from "@/lib/utils";

interface Props {
  /** Whether the hint is shown; hidden, it keeps its room. */
  show: boolean;
  text: string;
  id?: string;
  className?: string;
}

/**
 * A hint under a field that keeps its room while hidden, so its appearing does not move the
 * fields and buttons below it (#963). The room is held by an invisible copy of the text, put in
 * an attribute rather than a text node: neither assistive technologies nor text queries see it.
 */
export default function ReservedHint({ show, text, id, className }: Props) {
  return (
    <div className="grid mt-1 text-xs">
      <span
        aria-hidden="true"
        data-reserved-text={text}
        className="invisible col-start-1 row-start-1 before:content-[attr(data-reserved-text)]"
      />
      {show && <p id={id} className={cn("col-start-1 row-start-1", className)}>{text}</p>}
    </div>
  );
}
