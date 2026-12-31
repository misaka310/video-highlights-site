import { formatNextUpdate, formatUpdate } from "../lib/formatters.js";

type ViewSwitch = {
  active: "highlights" | "videos" | "fan";
  videoCount: number;
  onShowHighlights: () => void;
  onShowVideos: () => void;
  onShowFan: () => void;
};

type SiteHeaderProps = {
  siteName: string;
  updatedAt: string;
  nextUpdateAt: string;
  feedbackUrl?: string;
  viewSwitch?: ViewSwitch;
};

function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="currentColor" />
      <rect x="17" y="14" width="5" height="36" rx="2.5" fill="#0b0d14" />
      <path d="M29 20 47 32 29 44V20Z" fill="#0b0d14" />
    </svg>
  );
}

export function SiteHeader({ siteName, updatedAt, nextUpdateAt, feedbackUrl = "", viewSwitch }: SiteHeaderProps) {
  return (
    <header className="site-header">
      <div className="brand">
        <BrandMark />
        <h1>{siteName}</h1>
        <p>直近2ヶ月の配信の見どころをすぐ再生［非公式ファンサイト］</p>
      </div>
      <div className="header-side">
        {viewSwitch ? (
          <div className="view-switch" role="group" aria-label="表示切替">
            <button
              type="button"
              aria-pressed={viewSwitch.active === "highlights"}
              onClick={viewSwitch.onShowHighlights}
            >
              配信の見どころ
            </button>
            <button
              type="button"
              aria-pressed={viewSwitch.active === "videos"}
              onClick={viewSwitch.onShowVideos}
            >
              紹介動画
              <span className="view-switch-count">{viewSwitch.videoCount}</span>
            </button>
            <button type="button" aria-pressed={viewSwitch.active === "fan"} onClick={viewSwitch.onShowFan}>
              ファン作品<span className="view-switch-count">2</span>
            </button>
          </div>
        ) : null}
        <dl className="update-stack" aria-label="更新情報">
          <div><dt>データ更新</dt><dd>{formatUpdate(updatedAt)}</dd></div>
          <div><dt>次回更新予定</dt><dd>{formatNextUpdate(nextUpdateAt)}</dd></div>
        </dl>
        {feedbackUrl ? (
          <a className="feedback-link" href={feedbackUrl} target="_blank" rel="noreferrer">
            要望・誤り報告はこちら
          </a>
        ) : null}
      </div>
    </header>
  );
}
