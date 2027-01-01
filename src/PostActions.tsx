import * as Dialog from "@radix-ui/react-dialog";
import { Ellipsis, Flag, Pencil, Share2, Trash2 } from "lucide-react";
import { useState } from "react";
import { reportError } from "./lib/feedback";

type Props = {
  mine: boolean;
  text: string;
  share: () => Promise<void>;
  report: () => Promise<void>;
  edit: (text: string) => Promise<void>;
  remove: () => Promise<void>;
};

export function PostActions({
  mine,
  text,
  share,
  report,
  edit,
  remove,
}: Props) {
  const [panel, setPanel] = useState<"menu" | "edit" | "delete" | null>(null);
  const [position, setPosition] = useState({ top: 0, right: 0 });
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      setPanel(null);
    } catch (error) {
      if ((error as Error)?.name !== "AbortError") reportError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog.Root
      open={panel !== null}
      onOpenChange={(open) => {
        if (!busy) setPanel(open ? "menu" : null);
      }}
    >
      <Dialog.Trigger
        className="post-options"
        aria-label="Options de la publication"
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const height = mine ? 168 : 120;
          setPosition({
            right: Math.max(
              12,
              Math.min(innerWidth - rect.right, innerWidth - 232),
            ),
            top: Math.max(
              12,
              rect.bottom + height < innerHeight - 24
                ? rect.bottom
                : rect.top - height,
            ),
          });
        }}
      >
        <Ellipsis size={24} />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="post-shade" />
        <Dialog.Content
          className="post-popover"
          data-panel={panel}
          style={panel === "menu" ? position : undefined}
          aria-describedby={undefined}
        >
          <Dialog.Title>
            {panel === "menu"
              ? "Options de la publication"
              : panel === "edit"
                ? "Modifier la publication"
                : "Supprimer la publication ?"}
          </Dialog.Title>
          {panel === "menu" ? (
            <>
              {mine && (
                <button
                  onClick={() => {
                    setDraft(text);
                    setPanel("edit");
                  }}
                >
                  <Pencil />
                  Modifier
                </button>
              )}
              <button disabled={busy} onClick={() => void run(share)}>
                <Share2 />
                Partager
              </button>
              {mine ? (
                <button className="danger" onClick={() => setPanel("delete")}>
                  <Trash2 />
                  Supprimer
                </button>
              ) : (
                <button
                  className="danger"
                  disabled={busy}
                  onClick={() => void run(report)}
                >
                  <Flag />
                  Signaler
                </button>
              )}
            </>
          ) : panel === "edit" ? (
            <>
              <textarea
                autoFocus
                aria-label="Texte de la publication"
                maxLength={800}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
              <small>{draft.length}/800</small>
              <button
                disabled={busy || !draft.trim() || draft.trim() === text}
                onClick={() => void run(() => edit(draft.trim()))}
              >
                Enregistrer
              </button>
            </>
          ) : (
            <>
              <p>
                Elle disparaîtra du fil et de ton profil. Cette action est
                définitive.
              </p>
              <button
                className="danger"
                disabled={busy}
                onClick={() => void run(remove)}
              >
                Supprimer
              </button>
            </>
          )}
          {panel !== "menu" && (
            <Dialog.Close disabled={busy}>Annuler</Dialog.Close>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
