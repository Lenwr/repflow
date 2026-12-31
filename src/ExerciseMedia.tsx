import { useEffect, useRef, useState, type ImgHTMLAttributes } from "react";
import { readMoveKit } from "./lib/exerciseVideos";

function useMedia(path: string, attempt = 0) {
  const [media, setMedia] = useState<{ path: string; url?: string }>();
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    let url = "";
    readMoveKit(path, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setMedia({ path, url });
      })
      .catch(() => {
        if (!controller.signal.aborted) setMedia({ path });
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [path, attempt]);
  return media?.path === path ? media : undefined;
}

export function ExerciseImage({
  src = "",
  ...props
}: ImgHTMLAttributes<HTMLImageElement>) {
  const element = useRef<HTMLImageElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!element.current || !window.IntersectionObserver) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(element.current);
    return () => observer.disconnect();
  }, []);
  const owned = src.startsWith("movekit/");
  const media = useMedia(owned && visible ? src : "");
  return <img {...props} ref={element} src={owned ? media?.url : src} />;
}

export function ExerciseVideo({ path, name }: { path: string; name: string }) {
  const [attempt, retry] = useState(0);
  const [failed, setFailed] = useState(false);
  const media = useMedia(path, attempt);
  if (!media) return <p role="status">Chargement de la vidéo…</p>;
  if (!media.url || failed)
    return (
      <p role="status">
        Vidéo indisponible.{" "}
        <button
          type="button"
          onClick={() => {
            setFailed(false);
            retry((n) => n + 1);
          }}
        >
          Réessayer
        </button>
      </p>
    );
  return (
    <video
      aria-label={name}
      src={media.url}
      controls
      muted
      autoPlay
      loop
      playsInline
      onError={() => setFailed(true)}
    />
  );
}
