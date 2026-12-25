import { useEffect, useState } from "react";
import { heardKey, type HeardShow } from "@/lib/heard";
import { pickFor, type ShowPick } from "@/lib/show-pick";

type Book = {
  title: string;
  testament?: string;
  sections: { ref: string; title: string }[];
};

/**
 * Pick a text (and, for the Bible and the Book of Mormon, a book), then a section. Playing runs on through the
 * rest of the text in order: nothing is shuffled here.
 */
export function ScriptureBrowser({
  act,
  heard,
  onPlay,
}: {
  act: string;
  heard: HeardShow[];
  onPlay: (pick: ShowPick) => void;
}) {
  const [books, setBooks] = useState<Book[]>([]);
  const [down, setDown] = useState(false);
  const [testament, setTestament] = useState<string | null>(null);
  const [bookAt, setBookAt] = useState<number | null>(null);

  useEffect(() => {
    let dead = false;
    setDown(false);
    fetch(`/api/shows?act=${act}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("down");
        return (await res.json()) as { books?: Book[] };
      })
      .then((body) => {
        if (dead) return;
        const list = body.books ?? [];
        setBooks(list);
        setBookAt(list.length === 1 ? 0 : null);
      })
      .catch(() => !dead && setDown(true));
    return () => {
      dead = true;
    };
  }, [act]);

  const mine = heard.filter((item) => item.act === act);
  const heardRefs = new Set(mine.map(heardKey));
  const testaments = [...new Set(books.map((book) => book.testament).filter(Boolean))] as string[];
  const visible = books
    .map((book, at) => ({ book, at }))
    .filter(({ book }) =>
      testaments.length === 0 ? books.length > 1 : book.testament === testament,
    );
  const current = bookAt === null ? null : books[bookAt];

  return (
    <div className="show-browser">
      {books.length === 0 && !down ? <p className="scan-note">Loading</p> : null}
      {testaments.length > 0 ? (
        <div className="place-row" role="group" aria-label="Testament">
          {testaments.map((name) => (
            <button
              key={name}
              type="button"
              className="place-chip"
              aria-pressed={testament === name}
              onClick={() => {
                setBookAt(null);
                setTestament(testament === name ? null : name);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      ) : null}
      {visible.length > 0 && (testaments.length === 0 || testament) ? (
        <div className="year-row" role="group" aria-label="Book">
          {visible.map(({ book, at }) => (
            <button
              key={book.title}
              type="button"
              className="place-chip"
              data-heard={book.sections.some((s) => heardRefs.has(s.ref)) ? "1" : undefined}
              aria-pressed={bookAt === at}
              onClick={() => setBookAt(bookAt === at ? null : at)}
            >
              {book.title}
            </button>
          ))}
        </div>
      ) : null}
      {current ? (
        <>
          <button
            type="button"
            className="show-shuffle"
            onClick={() => onPlay({ ref: current.sections[0]!.ref })}
          >
            Play {books.length > 1 ? current.title : "from the start"}
          </button>
          <div className="show-list" role="group" aria-label={`${current.title} sections`}>
            {current.sections.map((section) => (
              <button
                key={section.ref}
                type="button"
                className="station-pick"
                data-heard={heardRefs.has(section.ref) ? "1" : undefined}
                onClick={() => onPlay({ ref: section.ref })}
              >
                <span className="truncate text-sm">{section.title}</span>
                <span className="eyebrow shrink-0 text-cyan">
                  {heardRefs.has(section.ref) ? "Heard" : "Play"}
                </span>
              </button>
            ))}
          </div>
          <p className="scan-note">Plays on in order to the end of the text.</p>
        </>
      ) : (
        <p className="scan-note">{books.length > 1 ? "Pick a book, then a section." : ""}</p>
      )}
      {mine.length > 0 ? (
        <div className="show-list" role="group" aria-label="Heard">
          <p className="eyebrow text-magenta">Heard · tap to replay</p>
          {mine.slice(0, 6).map((item) => (
            <button
              key={`${item.act}-${heardKey(item)}`}
              type="button"
              className="station-pick"
              data-heard="1"
              onClick={() => onPlay(pickFor(item))}
            >
              <span className="truncate text-sm">{item.title}</span>
              <span className="eyebrow shrink-0 text-magenta">Again</span>
            </button>
          ))}
        </div>
      ) : null}
      {down ? (
        <p className="scan-note" role="alert">
          That text did not answer.
        </p>
      ) : null}
    </div>
  );
}
