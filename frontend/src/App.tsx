import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { Empty } from "@cloudflare/kumo";
import { ActivityMap } from "./components/activity-map.js";
import { CaptionPanel } from "./components/caption-panel.js";
import { ProducedVideosView } from "./components/produced-videos-view.js";
import { SiteHeader } from "./components/site-header.js";
import { VodRail } from "./components/vod-rail.js";
import type { HighlightSegment } from "./domain/vod.js";
import { useMediaQuery } from "./hooks/use-media-query.js";
import { useProducedVideos } from "./hooks/use-produced-videos.js";
import { useSiteMetadata } from "./hooks/use-site-metadata.js";
import { useVodPage } from "./hooks/use-vod-page.js";
import { createActivityGeometry, createActivityOverlay } from "./lib/activity-geometry.js";
import { extractAnoneStatements, extractAnosaStatements, resolveCaptionWindow, type AnosaStatement, type CaptionData } from "./lib/captions.js";
import { createVodSwitchPlaybackOptions } from "./player/playback-request.js";
import { findProducedVideo } from "./lib/produced-videos.js";
import { getVodProvider, pageUrl, parsePageSearch, resolveDurationSec, normalizeAssetPath } from "./lib/vod-data.js";
import { TwitchPlayer, type TwitchPlayerHandle } from "./twitch-player";

function parseViewSearch(search: string): { view: "highlights" | "videos" | "fan"; videoId: string } {
  const params = new URLSearchParams(search);
  const videoId = params.get("video") || "";
  const view = params.get("view") === "fan" ? "fan" : params.get("view") === "videos" || videoId ? "videos" : "highlights";
  return { view, videoId };
}

export default function App() {
  const [page, setPageState] = useState(() => parsePageSearch(location.search));
  const initialView = parseViewSearch(location.search);
  const { data, error } = useVodPage(page);
  const { videos: producedVideos } = useProducedVideos();
  const [view, setView] = useState<"highlights" | "videos" | "fan">(initialView.view);
  const [activeProducedVideoId, setActiveProducedVideoId] = useState(initialView.videoId);
  const playerRef = useRef<TwitchPlayerHandle>(null);
  const [activeVodId, setActiveVodId] = useState("");
  const [activeSegmentId, setActiveSegmentId] = useState("");
  const [positionSec, setPositionSec] = useState(0);
  const [playerState, setPlayerState] = useState("待機中");
  const [captions, setCaptions] = useState<CaptionData | null>(null);
  const compactActivityMap = useMediaQuery("(max-width: 600px)");
  const [mobilePlaybackStarted, setMobilePlaybackStarted] = useState(false);

  useSiteMetadata(data?.siteConfig);

  useEffect(() => {
    if (!data) return;
    const firstVod = data.vods[0];
    const firstSegment = firstVod?.items?.[0];
    setActiveVodId(firstVod?.vod_id || "");
    setActiveSegmentId(firstSegment?.id || "");
    setPositionSec(Number(firstSegment?.start_sec || 0));
  }, [data]);

  useEffect(() => {
    if (!data || data.requestedPage !== page || data.page === page) return;
    history.replaceState({}, "", pageUrl(location.href, data.page));
    setPageState(data.page);
  }, [data, page]);

  useEffect(() => {
    let cancelled = false;
    setCaptions(null);
    if (!activeVodId) {
      return () => {
        cancelled = true;
      };
    }

    void fetch(`/data/captions/${activeVodId}.json`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return null;
        const payload = (await response.json()) as CaptionData;
        if (payload.video_id !== activeVodId || !Array.isArray(payload.cues)) return null;
        return payload;
      })
      .then((payload) => {
        if (!cancelled) setCaptions(payload);
      })
      .catch(() => {
        if (!cancelled) setCaptions(null);
      });

    return () => {
      cancelled = true;
    };
  }, [activeVodId]);

  useEffect(() => {
    const firstVod = data?.vods[0];
    const firstSegment = firstVod?.items?.[0];
    if (!firstVod || !playerRef.current) return;
    if (matchMedia("(max-width: 600px)").matches) { setMobilePlaybackStarted(false); return; }
    playerRef.current.requestPlayback(firstVod.vod_id, Number(firstSegment?.start_sec || 0), {
      autoplay: false,
      muted: true,
      triggeredByUser: false,
      provider: getVodProvider(firstVod),
    });
  }, [data]);

  const activeVod = data?.vods.find((vod) => vod.vod_id === activeVodId) || data?.vods[0] || null;
  const segments = useMemo(() => activeVod?.items?.slice(0, 3) || [], [activeVod]);
  const activeSegment = segments.find((segment) => segment.id === activeSegmentId) || segments[0] || null;
  const durationSec = resolveDurationSec(activeVod);
  const activityGeometry = useMemo(
    () => createActivityGeometry(activeVod?.activity_map?.buckets || [], compactActivityMap),
    [activeVod?.activity_map?.buckets, compactActivityMap],
  );
  const activityOverlay = useMemo(
    () => createActivityOverlay({
      durationSec,
      positionSec,
      segmentStartSec: activeSegment?.start_sec,
      segmentEndSec: activeSegment?.end_sec,
      lastCommentSec: activeVod?.activity_map?.last_comment_sec,
    }),
    [activeSegment?.end_sec, activeSegment?.start_sec, activeVod?.activity_map?.last_comment_sec, durationSec, positionSec],
  );

  const anosaStatements = useMemo(
    () => extractAnosaStatements(captions?.cues || []),
    [captions?.cues],
  );
  const anoneStatements = useMemo(
    () => extractAnoneStatements(captions?.cues || []),
    [captions?.cues],
  );
  const captionWindow = useMemo(
    () => resolveCaptionWindow(captions?.cues || [], positionSec),
    [captions?.cues, positionSec],
  );

  function setPage(nextPage: number) {
    const safePage = Math.max(1, nextPage);
    history.replaceState({}, "", pageUrl(location.href, safePage));
    setPageState(safePage);
  }

  function updateProducedVideoParam(videoId: string) {
    const url = new URL(location.href);
    if (videoId) url.searchParams.set("video", videoId);
    else url.searchParams.delete("video");
    history.replaceState({}, "", url.toString());
  }

  function showProducedVideos() {
    if (!producedVideos.length) return;
    const url = new URL(location.href);
    url.searchParams.set("view", "videos");
    url.searchParams.set("video", activeProducedVideoId || producedVideos[0].video_id);
    history.replaceState({}, "", url.toString());
    setActiveProducedVideoId(activeProducedVideoId || producedVideos[0].video_id);
    setView("videos");
    playerRef.current?.pause();
  }

  function showHighlights() {
    const url = new URL(location.href);
    url.searchParams.delete("view");
    url.searchParams.delete("video");
    history.replaceState({}, "", url.toString());
    setView("highlights");
  }

  function showFan() {
    const url = new URL(location.href);
    url.searchParams.set("view", "fan");
    url.searchParams.delete("video");
    history.replaceState({}, "", url.toString());
    playerRef.current?.pause();
    setView("fan");
  }

  function selectProducedVideo(videoId: string) {
    setActiveProducedVideoId(videoId);
    updateProducedVideoParam(videoId);
  }

  const watchingVideos = view === "videos" && producedVideos.length > 0;
  const activeProducedVideo = watchingVideos ? findProducedVideo(producedVideos, activeProducedVideoId) || producedVideos[0] : null;
  const previousViewRef = useRef<"highlights" | "videos" | "fan">(view);

  useEffect(() => {
    const previousView = previousViewRef.current;
    previousViewRef.current = view;
    if (previousView === view || view !== "highlights" || !activeVod) return;
    if (matchMedia("(max-width: 600px)").matches) { setMobilePlaybackStarted(false); return; }
    // 一覧から戻るとVODプレイヤーは作り直されるため、直前のVODと位置を復元する。
    playerRef.current?.requestPlayback(activeVod.vod_id, Number(activeSegment?.start_sec ?? positionSec) || 0, {
      autoplay: false,
      muted: true,
      triggeredByUser: false,
      provider: getVodProvider(activeVod),
    });
  }, [activeSegment?.start_sec, activeVod, positionSec, view]);

  function requestUserPlayback(vodId: string, startSec: number, provider = getVodProvider(activeVod)) {
    if (matchMedia("(max-width: 600px)").matches) {
      setMobilePlaybackStarted(true);
      const player = document.getElementById("player-frame");
      if (player && player.getBoundingClientRect().top < 0) {
        player.scrollIntoView({ block: "start", behavior: "auto" });
      }
    }
    const safeStartSec = Math.max(0, Math.floor(Number(startSec) || 0));
    setPositionSec(safeStartSec);
    playerRef.current?.requestPlayback(vodId, safeStartSec, {
      autoplay: true,
      muted: false,
      triggeredByUser: true,
      provider,
    });
  }

  function selectVod(vodId: string) {
    const vod = data?.vods.find((entry) => entry.vod_id === vodId);
    const first = vod?.items?.[0];
    const startSec = Number(first?.start_sec || 0);
    setActiveVodId(vodId);
    setActiveSegmentId(first?.id || "");
    setPositionSec(Math.max(0, Math.floor(startSec)));
    if (matchMedia("(max-width: 600px)").matches) {
      playerRef.current?.pause();
      setMobilePlaybackStarted(false);
      return;
    }
    playerRef.current?.requestPlayback(vodId, startSec, createVodSwitchPlaybackOptions(getVodProvider(vod)));
  }

  function selectSegment(segment: HighlightSegment) {
    setActiveSegmentId(segment.id);
    requestUserPlayback(activeVod?.vod_id || "", segment.start_sec);
  }

  function selectPhrase(statement: AnosaStatement) {
    setActiveSegmentId("");
    requestUserPlayback(activeVod?.vod_id || "", statement.start_sec);
  }

  function seekByMap(event: MouseEvent<HTMLButtonElement>) {
    if (!durationSec || !activeVod) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    requestUserPlayback(activeVod.vod_id, Math.floor(durationSec * ratio));
  }

  function rewindTenSeconds() {
    if (!activeVod) return;
    const current = playerRef.current?.getCurrentTime({ preferPendingSeek: true });
    const base = current == null ? positionSec : current;
    requestUserPlayback(activeVod.vod_id, Math.max(0, Math.floor(base) - 10));
  }

  if (error) {
    return (
      <main className="preview-shell preview-shell--empty">
        <Empty title="表示データがありません" description={error} />
      </main>
    );
  }

  if (!data) {
    return <main className="loading-state">読み込み中...</main>;
  }

  if (!activeVod) {
    return (
      <main className="preview-shell preview-shell--empty">
        <Empty title="表示データがありません" description="公開中のVODデータがまだありません。" />
      </main>
    );
  }

  const siteName = String(data.siteConfig.site?.name || "YouTube Highlights").trim();

  return (
    <div className="preview-shell">
      <SiteHeader
        siteName={siteName}
        updatedAt={data.updatedAt}
        nextUpdateAt={data.nextUpdateAt}
        feedbackUrl={data.siteConfig.site?.feedback_url || ""}
        viewSwitch={{
          active: view,
          videoCount: producedVideos.length,
          onShowHighlights: () => { if (view !== "highlights") showHighlights(); },
          onShowVideos: () => { if (!watchingVideos) showProducedVideos(); },
          onShowFan: showFan,
        }}
      />

      {view === "fan" ? (
        <main className="fan-view" aria-label="ファン作品">
          <div className="fan-heading"><div><span className="fan-kicker">FAN PROJECTS</span><h2>ファン作品</h2><p>ドチタオをきっかけに制作した、紹介サイトとホラーゲーム。</p></div><span className="fan-label">非公式ファン作品</span></div>
          <p className="fan-notice">どちらもファンによる非公式作品です。本人・公式運営とは関係ありません。</p>
          <div className="fan-grid">
            <article className="fan-card"><a className="fan-image" href="/fan/intro/index.html"><img src="/fan/intro-preview-current.jpg" alt="ドチタオ紹介サイトの湖の風景" /></a><div className="fan-copy"><span className="fan-type">紹介サイト</span><h3>ドチタオ</h3><p>配信・動画、言葉やエピソードを紹介するファンサイト。</p><a className="fan-go" href="/fan/intro/index.html">紹介サイトを見る <span aria-hidden="true">↗</span></a></div></article>
            <article className="fan-card"><a className="fan-image" href="/fan/nukegara/index.html"><img src="/fan/nukegara-preview.png" alt="脱け殻のタイトル画面" /></a><div className="fan-copy"><span className="fan-type horror">3Dホラーゲーム</span><h3>脱け殻</h3><p>夜の爬蟲館を探索する、非公式のフィクション作品。</p><p className="fan-warning">⚠ 音・強い暗転・顔の接近あり</p><a className="fan-go" href="/fan/nukegara/index.html">ゲームを開く <span aria-hidden="true">↗</span></a></div></article>
          </div>
        </main>
      ) : watchingVideos && activeProducedVideo ? (
        <ProducedVideosView
          videos={producedVideos}
          activeVideo={activeProducedVideo}
          onSelect={selectProducedVideo}
        />
      ) : (
        <main className="content-grid">
          <section className="player-column" aria-label="再生エリア">
            <div className="playback-surface">
                  <TwitchPlayer
                    ref={playerRef}
                    onPositionChange={setPositionSec}
                    onStatusChange={(label) => setPlayerState(label)}
                  />
                  {compactActivityMap && !mobilePlaybackStarted ? (
                    <button className="mobile-video-start" type="button" aria-label="見どころから再生"
                      onClick={() => requestUserPlayback(activeVod.vod_id, Number(activeSegment?.start_sec ?? positionSec), getVodProvider(activeVod))}>
                      {activeSegment?.screenshot_url || activeVod.thumbnail_url ? <img src={normalizeAssetPath(activeSegment?.screenshot_url || activeVod.thumbnail_url)} alt="" /> : null}
                      <span className="mobile-video-start-icon" aria-hidden="true">▶</span>
                      <span className="mobile-video-start-label">見どころから再生</span>
                    </button>
                  ) : null}
                  <div className={captions ? "playback-assist-panel" : "playback-assist-panel playback-assist-panel--map-only"}>
                    <ActivityMap
                      geometry={activityGeometry}
                      overlay={activityOverlay}
                      positionSec={positionSec}
                      onSeek={seekByMap}
                      onRewind={rewindTenSeconds}
                    />
                    {captions ? <CaptionPanel window={captionWindow} /> : null}
                  </div>
            </div>
          </section>

          <VodRail
            vods={data.vods}
            activeVod={activeVod}
            segments={segments}
            activeSegmentId={activeSegment?.id || ""}
            anosaStatements={anosaStatements}
            anoneStatements={anoneStatements}
            captionsAvailable={Boolean(captions)}
            durationSec={durationSec}
            playerState={playerState}
            positionSec={positionSec}
            page={page}
            totalCount={data.totalCount}
            onSelectVod={selectVod}
            onSelectSegment={selectSegment}
            onSelectPhrase={selectPhrase}
            onSetPage={setPage}
          />
        </main>
      )}
    </div>
  );
}