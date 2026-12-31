import { useState } from "react";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import type { HighlightSegment, VodData } from "../domain/vod.js";
import { VOD_PAGE_SIZE } from "../domain/vod.js";
import type { AnosaStatement } from "../lib/captions.js";
import { formatClock, formatDate } from "../lib/formatters.js";
import { resolveDurationSec } from "../lib/vod-data.js";
import { AnosaList } from "./anosa-list.js";
import { HighlightList } from "./highlight-list.js";
import { StreamSummary } from "./stream-summary.js";

type VodRailProps = {
  vods: VodData[];
  activeVod: VodData;
  segments: HighlightSegment[];
  activeSegmentId: string;
  anosaStatements: AnosaStatement[];
  anoneStatements: AnosaStatement[];
  captionsAvailable: boolean;
  durationSec: number;
  playerState: string;
  positionSec: number;
  page: number;
  totalCount: number;
  onSelectVod: (vodId: string) => void;
  onSelectSegment: (segment: HighlightSegment) => void;
  onSelectPhrase: (statement: AnosaStatement) => void;
  onSetPage: (page: number) => void;
};

type ContentTab = "highlights" | "anosa" | "anone";

export function VodRail({
  vods,
  activeVod,
  segments,
  activeSegmentId,
  anosaStatements,
  anoneStatements,
  captionsAvailable,
  durationSec,
  playerState,
  positionSec,
  page,
  totalCount,
  onSelectVod,
  onSelectSegment,
  onSelectPhrase,
  onSetPage,
}: VodRailProps) {
  const [contentTab, setContentTab] = useState<ContentTab>("highlights");
  const phrase = contentTab === "anosa" ? "あのさ" : "あのね";
  const phraseStatements = contentTab === "anosa" ? anosaStatements : anoneStatements;
  const pageCount = Math.max(1, Math.ceil(totalCount / VOD_PAGE_SIZE));
  const rangeStart = totalCount ? (page - 1) * VOD_PAGE_SIZE + 1 : 0;
  const rangeEnd = Math.min(totalCount, page * VOD_PAGE_SIZE);
  const contentTabs: { value: ContentTab; label: string; count: string }[] = [
    { value: "highlights", label: "見どころ", count: String(segments.length) },
    { value: "anosa", label: "あのさ", count: captionsAvailable ? String(anosaStatements.length) : "—" },
    { value: "anone", label: "あのね", count: captionsAvailable ? String(anoneStatements.length) : "—" },
  ];

  return (
    <aside className="highlight-column" aria-label="VODと見どころ一覧">
      <section className="panel archive-card" aria-label="配信アーカイブ">
        <div className="panel-head">
          <h2 className="panel-title">配信アーカイブ</h2>
          <nav className="pager" aria-label="ページ移動">
            <button type="button" aria-label="前のページ" disabled={page <= 1} onClick={() => onSetPage(page - 1)}>
              <CaretLeftIcon weight="bold" aria-hidden="true" />
            </button>
            <span className="pager-range mono">{rangeStart}–{rangeEnd} / {totalCount}</span>
            <button type="button" aria-label="次のページ" disabled={page >= pageCount} onClick={() => onSetPage(page + 1)}>
              <CaretRightIcon weight="bold" aria-hidden="true" />
            </button>
          </nav>
        </div>
        <div className="archive-list" role="tablist" aria-label="配信を選ぶ">
          {vods.map((vod) => {
            const selected = vod.vod_id === activeVod.vod_id;
            const vodDuration = resolveDurationSec(vod);
            return (
              <button
                key={vod.vod_id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`archive-item${selected ? " is-selected" : ""}`}
                onClick={() => onSelectVod(vod.vod_id)}
              >
                <span className="archive-date">
                  <strong className="mono">{formatDate(vod.published_at, { month: "numeric", day: "numeric" })}</strong>
                  <span>{formatDate(vod.published_at, { weekday: "short" })}</span>
                </span>
                <span className="archive-title">{String(vod.title || "").trim() || "―"}</span>
                <span className="archive-duration mono">{vodDuration > 0 ? formatClock(vodDuration) : "―"}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="panel vod-list-card" aria-label="見どころ">
        <div className="content-tabs" role="tablist" aria-label="見どころ表示">
          {contentTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={contentTab === tab.value}
              className={contentTab === tab.value ? "is-active" : ""}
              onClick={() => setContentTab(tab.value)}
            >
              {tab.label}
              <span>{tab.count}</span>
            </button>
          ))}
        </div>
        <div className="content-body">
          {contentTab === "highlights" ? (
            <HighlightList
              vodId={activeVod.vod_id}
              provider={activeVod.provider}
              vodThumbnailUrl={activeVod.thumbnail_url}
              segments={segments}
              activeSegmentId={activeSegmentId}
              onSelect={onSelectSegment}
            />
          ) : (
            <AnosaList
              phrase={phrase}
              statements={phraseStatements}
              positionSec={positionSec}
              captionsAvailable={captionsAvailable}
              onSelect={onSelectPhrase}
            />
          )}
        </div>
      </section>

      <section className="panel stream-summary-card">
        <StreamSummary
          vod={activeVod}
          durationSec={durationSec}
          playerState={playerState}
          positionSec={positionSec}
        />
      </section>
    </aside>
  );
}
