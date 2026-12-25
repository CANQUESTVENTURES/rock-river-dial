import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { AdInfo, AdLink } from "@/lib/ad-info";
import { useDialogFocus } from "@/lib/use-dialog-focus";

type OpenAd = (info: AdInfo, anchor: DOMRect) => void;

const AdInfoContext = createContext<OpenAd>(() => {});

export function useAdInfo(): OpenAd {
  return useContext(AdInfoContext);
}

type Open = { info: AdInfo; anchor: DOMRect };

/** One info card for every ad spot. The page underneath does not move. */
export function AdInfoProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState<Open | null>(null);
  return (
    <AdInfoContext.Provider value={(info, anchor) => setOpen({ info, anchor })}>
      {children}
      {open ? <AdInfoBox info={open.info} anchor={open.anchor} onClose={() => setOpen(null)} /> : null}
    </AdInfoContext.Provider>
  );
}

function AdInfoBox({ info, anchor, onClose }: { info: AdInfo; anchor: DOMRect; onClose: () => void }) {
  const cardRef = useRef<HTMLDivElement>(null);
  useDialogFocus(cardRef, { modal: true });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const margin = 10;
  const gap = 8;
  const width = Math.min(340, window.innerWidth - margin * 2);
  let left = anchor.left + anchor.width / 2 - width / 2;
  left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));
  const roomBelow = window.innerHeight - anchor.bottom - gap - margin;
  const roomAbove = anchor.top - gap - margin;
  const drop = roomBelow >= roomAbove;
  const maxHeight = Math.min(420, Math.max(96, drop ? roomBelow : roomAbove));
  const originX = ((anchor.left + anchor.width / 2 - left) / width) * 100;
  const place = drop
    ? { top: anchor.bottom + gap }
    : { bottom: window.innerHeight - anchor.top + gap };

  return (
    <div className="ad-info-layer">
      <button
        type="button"
        className="ad-info-shade"
        aria-label="Close ad"
        tabIndex={-1}
        onClick={onClose}
      />
      <div
        ref={cardRef}
        tabIndex={-1}
        className="ad-info-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ad-info-title"
        style={{
          left,
          width,
          maxHeight,
          transformOrigin: `${originX}% ${drop ? "0" : "100"}%`,
          ...place,
        }}
      >
        <header className="ad-info-head">
          {info.logo || info.tile ? null : (
            <span className="ad-info-mark" aria-hidden="true">
              {info.mark}
            </span>
          )}
          <h2 id="ad-info-title">{info.name}</h2>
          <button type="button" className="ad-info-x" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="ad-info-body">
          {info.logo ? (
            <AdLogo
              logo={info.logo}
              className={info.tileTone === "cream" ? "ad-info-logo is-cream" : "ad-info-logo"}
            />
          ) : null}
          {info.description ? <p>{info.description}</p> : null}
          {info.phone ? (
            <p>
              <PhoneLine phone={info.phone} />
            </p>
          ) : null}
          {info.address ? <p>{info.address}</p> : null}
          {info.places?.map((place) => (
            <p key={`${place.address}-${place.phone}`}>
              {place.address}
              <br />
              <PhoneLine phone={place.phone} />
            </p>
          ))}
          {info.hours ? <p>{info.hours}</p> : null}
          {info.website || info.social?.length ? (
            <p className="ad-info-links">
              {info.website ? <LinkLine link={info.website} /> : null}
              {info.social?.map((link) => (
                <LinkLine key={link.label} link={link} />
              ))}
            </p>
          ) : null}
          {info.note ? <p>{info.note}</p> : null}
          {info.promo ? <p className="ad-info-promo">{info.promo}</p> : null}
        </div>
      </div>
    </div>
  );
}

export function AdLogo({
  logo,
  className,
}: {
  logo: { webp: string; png: string };
  className?: string;
}) {
  return (
    <picture className={className}>
      <source srcSet={logo.webp} type="image/webp" />
      <img src={logo.png} alt="" />
    </picture>
  );
}

function PhoneLine({ phone }: { phone: string }) {
  const digits = phone.replace(/[^\d+]/g, "");
  if (digits.replace(/\D/g, "").length < 7) return phone;
  return <a href={`tel:${digits}`}>{phone}</a>;
}

function LinkLine({ link }: { link: AdLink }) {
  if (!/^https?:\/\//.test(link.href)) return <span>{link.label}</span>;
  return (
    <a href={link.href} target="_blank" rel="noreferrer">
      {link.label}
    </a>
  );
}
