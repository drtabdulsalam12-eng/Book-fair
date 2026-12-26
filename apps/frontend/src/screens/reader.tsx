import { useEffect, useRef, useState } from "react";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { api } from "../lib/api";
import { useData, useStored, type BookView } from "../lib/app";
import { num, tr } from "../lib/i18n";
import { Icon } from "../ui/icons";
import { Back, Problem, Skeleton } from "../ui/kit";

/** Reads an approved PDF inside the app, one page at a time, without a download button. */
export function Reader({ id }: { id: string }) {
  const { data: book } = useData<BookView>(`/books/${id}`);
  const [doc, setDoc] = useState<any>(null);
  const [page, setPage] = useStored(`bv.page:${id}`, 1);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      const [{ data }, pdfjs] = await Promise.all([api("GET", `/books/${id}/pdf`), import("pdfjs-dist")]);
      pdfjs.GlobalWorkerOptions.workerSrc = worker;
      const loaded = await pdfjs.getDocument({ data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) }).promise;
      if (live) setDoc(loaded);
    })().catch((e: Error) => live && setError(e.message));
    return () => void (live = false);
  }, [id]);
  useEffect(() => {
    if (!doc || !canvas.current) return;
    let task: any;
    let cancelled = false;
    doc.getPage(Math.min(page, doc.numPages)).then((p: any) => {
      if (cancelled || !canvas.current) return;
      const viewport = p.getViewport({ scale: 2 });
      canvas.current.width = viewport.width;
      canvas.current.height = viewport.height;
      task = p.render({ canvas: canvas.current, viewport });
      task.promise.catch(() => {});
    });
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, page]);
  return (
    <main className="reader">
      <Back
        title={book?.title}
        aside={
          <button
            className="iconbtn"
            onClick={() => setZoom(zoom >= 2 ? 1 : zoom + 0.5)}
            aria-label={tr("تكبير", "Zoom")}
          >
            {tr("أأ", "Aa")}
          </button>
        }
      />
      {error ? (
        <Problem message={error} />
      ) : !doc ? (
        <Skeleton />
      ) : (
        <>
          <div style={{ overflow: "auto" }} onContextMenu={(e) => e.preventDefault()}>
            <canvas ref={canvas} style={{ width: `${zoom * 100}%` }} />
          </div>
          <p className="center">
            <small>
              {tr(
                "للقراءة داخل التطبيق فقط، بإذن الكاتب.",
                "For reading in the app only, with the author's permission.",
              )}
            </small>
          </p>
          <div className="actions" style={{ alignItems: "center" }}>
            <button
              className="btn ghost small"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              aria-label={tr("السابقة", "Previous")}
            >
              <Icon name="back" />
            </button>
            <small className="center">
              {tr("صفحة", "Page")} {num(Math.min(page, doc.numPages))} {tr("من", "of")} {num(doc.numPages)}
            </small>
            <button
              className="btn ghost small"
              disabled={page >= doc.numPages}
              onClick={() => setPage(page + 1)}
              aria-label={tr("التالية", "Next")}
            >
              <Icon name="chevron" />
            </button>
          </div>
        </>
      )}
    </main>
  );
}
