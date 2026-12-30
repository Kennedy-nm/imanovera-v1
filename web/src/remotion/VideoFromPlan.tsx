// 19a VideoFromPlan.tsx
import {Fragment} from 'react';
import {
  AbsoluteFill,
  Easing,
  Html5Audio,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {MUSIC_TRACKS} from '../lib/music';
import {
  dialogueTimeline,
  planDurationInFrames,
  type CharacterLayer,
  type ImageLayer,
  type Plan,
  type Scene,
  type SceneMotion,
} from './plan';

const TRANSITION_FRAMES = 24;

// How a picture moves during its scene. t goes from 0 to 1. Without a choice, the old gentle zoom is used.
function motionCss(m: SceneMotion | undefined, t: number, fallbackScale: number): string {
  switch (m) {
    case 'none':
      return 'scale(1)';
    case 'zoom-in':
      return `scale(${1 + 0.15 * t})`;
    case 'zoom-out':
      return `scale(${1.15 - 0.15 * t})`;
    case 'pan-left':
      return `scale(1.12) translateX(${3 - 6 * t}%)`;
    case 'pan-right':
      return `scale(1.12) translateX(${-3 + 6 * t}%)`;
    default:
      return `scale(${fallbackScale})`;
  }
}

// Each character in a scene gets its own colour, so you can see who is speaking.
const SPEAKER_COLORS = ['#ffd166', '#6ee7b7', '#93c5fd'];

const SceneView: React.FC<{scene: Scene; durationInFrames: number; isFirst: boolean; captions: boolean}> = ({
  scene,
  durationInFrames,
  isFirst,
  captions,
}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const portrait = height > width;
  const square = height === width;
  const photo0 = !!scene.layers?.some((l) => l.type === 'image' && !!(l as ImageLayer).url);
  // Character size is measured against the short side, so it is the same in both shapes.
  const unit = Math.min(width, height);
  // Where things sit. In a tall video, titles and captions stay clear of the top and bottom edges,
  // where TikTok, Shorts and Reels draw their own buttons and text.
  const L = square
    ? {titleTop: photo0 ? 50 : 60, titleSide: 60, titleSize: 54, capBottom: 70, capSide: 60, capSize: 30, chipSize: 26,
       charBottom: 130, barBottom: 122, photoSide: 60, photoTop: 150, photoBottom: 200, fromX: 360}
    : portrait
    ? {titleTop: photo0 ? 190 : 170, titleSide: 50, titleSize: 56, capBottom: 260, capSide: 40, capSize: 36, chipSize: 30,
       charBottom: 450, barBottom: 442, photoSide: 36, photoTop: 340, photoBottom: 480, fromX: 300}
    : {titleTop: photo0 ? 28 : 36, titleSide: 60, titleSize: 52, capBottom: 30, capSide: 80, capSize: 28, chipSize: 24,
       charBottom: 100, barBottom: 92, photoSide: 60, photoTop: 110, photoBottom: 150, fromX: 440};

  const photo = scene.layers?.find((l): l is ImageLayer => l.type === 'image' && !!l.url);
  const characters = (scene.layers ?? []).filter((l): l is CharacterLayer => l.type === 'character' && !!l.url);
  const fullPicture = !photo && scene.imageUrl ? scene.imageUrl : null;

  // A walkthrough step can show a screenshot or a part of a screen recording. A recording that is shorter than
  // its scene plays a little slower (never below half speed) so it does not stop early.
  const clip = photo?.video;
  const clipFrames = clip ? Math.max(1, Math.round((clip.endSec - clip.startSec) * fps)) : 0;
  const clipRate = clip ? Math.max(0.5, Math.min(1, clipFrames / Math.max(1, durationInFrames))) : 1;
  const mediaEl = (src: string, style: React.CSSProperties) =>
    clip ? (
      <OffthreadVideo
        src={src}
        muted
        trimBefore={Math.round(clip.startSec * fps)}
        trimAfter={Math.round(clip.endSec * fps)}
        playbackRate={clipRate}
        style={style}
      />
    ) : (
      <Img src={src} style={style} />
    );

  const timeline = dialogueTimeline(scene.dialogue, fps);
  const hasDialogue = timeline.length > 0;
  const active = timeline.find((t) => frame >= t.startFrame && frame < t.endFrame);
  const speakingId = active?.line.characterId ?? null;

  // Every scene after the first slides in over the one before it.
  // Titles and characters start as the scene arrives, not after the slide has finished.
  const base = isFirst ? 0 : 4;
  const slide = isFirst
    ? 0
    : interpolate(frame, [0, TRANSITION_FRAMES], [width, 0], {
        easing: Easing.out(Easing.cubic),
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });

  // While the next scene slides in, this scene drifts left and dims a little.
  const outgoing = Math.max(0, frame - durationInFrames);
  const drift = interpolate(outgoing, [0, TRANSITION_FRAMES], [0, -width * 0.25], {
    easing: Easing.out(Easing.cubic),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const dim = interpolate(outgoing, [0, TRANSITION_FRAMES], [0, 0.45], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const zoom = interpolate(frame, [0, Math.max(1, durationInFrames)], [1, photo ? 1.05 : 1.08]);
  const progress = Math.min(1, frame / Math.max(1, durationInFrames));
  const fade = interpolate(frame, [base, base + 15], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const rise = interpolate(frame, [base, base + 15], [24, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

  const speakerIndex = active?.line.characterId
    ? characters.findIndex((c) => c.characterId === active.line.characterId)
    : -1;
  const speakerChip =
    active && active.line.characterId
      ? {name: active.line.speakerName, color: SPEAKER_COLORS[Math.max(0, speakerIndex) % SPEAKER_COLORS.length]}
      : null;
  const captionText = active ? active.line.text : hasDialogue ? '' : scene.narration;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: scene.background,
        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
        transform: `translateX(${slide + drift}px)`,
        boxShadow: slide > 0 ? '-24px 0 48px rgba(0,0,0,0.35)' : undefined,
      }}
    >
      {fullPicture && (
        <>
          <AbsoluteFill style={{overflow: 'hidden'}}>
            <Img
              src={fullPicture}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                transform: motionCss(scene.motion, progress, characters.length > 0 ? 1 + (zoom - 1) / 2 : zoom),
              }}
            />
          </AbsoluteFill>
          <AbsoluteFill style={{backgroundColor: 'rgba(0,0,0,0.12)'}} />
        </>
      )}

      {photo?.url && (
        <div
          style={{
            position: 'absolute',
            left: L.photoSide,
            right: L.photoSide,
            top: L.photoTop,
            bottom: L.photoBottom,
            overflow: 'hidden',
            borderRadius: 16,
            backgroundColor: 'rgba(255,255,255,0.06)',
          }}
        >
          {photo.focus && photo.aspect ? (
            (() => {
              // Walkthrough step: zoom towards the part of the screenshot being explained and draw a box around it.
              const cW = width - 2 * L.photoSide;
              const cH = height - L.photoTop - L.photoBottom;
              const shown = photo.aspect > cW / cH ? {w: cW, h: cW / photo.aspect} : {w: cH * photo.aspect, h: cH};
              const offX = (cW - shown.w) / 2;
              const offY = (cH - shown.h) / 2;
              const fx = offX + photo.focus.x * shown.w;
              const fy = offY + photo.focus.y * shown.h;
              const fw = Math.max(8, photo.focus.w * shown.w);
              const fh = Math.max(8, photo.focus.h * shown.h);
              const cx = fx + fw / 2;
              const cy = fy + fh / 2;
              const target = Math.min(2.4, Math.max(1, 0.7 * Math.min(cW / fw, cH / fh)));
              const e = interpolate(frame, [base + 14, base + 50], [0, 1], {
                easing: Easing.inOut(Easing.cubic),
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
              const k = 1 + (target - 1) * e;
              const boxOpacity = interpolate(frame, [base + 6, base + 22], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
              const chipY = fy > 56 ? fy - 52 / k : fy + fh + 10 / k;
              return (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    transformOrigin: `${cx}px ${cy}px`,
                    transform: `translate(${(cW / 2 - cx) * e}px, ${(cH / 2 - cy) * e}px) scale(${k})`,
                  }}
                >
                  {mediaEl(photo.url, {width: '100%', height: '100%', objectFit: 'contain'})}
                  <div
                    style={{
                      position: 'absolute',
                      left: fx,
                      top: fy,
                      width: fw,
                      height: fh,
                      border: `${4 / k}px solid #ffd166`,
                      borderRadius: 10 / k,
                      boxShadow: '0 0 0 9999px rgba(0,0,0,0.38)',
                      opacity: boxOpacity,
                      boxSizing: 'border-box',
                    }}
                  />
                  {(photo.focus.label || scene.step) && (
                    <div
                      style={{
                        position: 'absolute',
                        left: fx,
                        top: chipY,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8 / k,
                        opacity: boxOpacity,
                        fontSize: 26 / k,
                        fontWeight: 800,
                        color: '#111111',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {scene.step && (
                        <span
                          style={{
                            backgroundColor: '#ffd166',
                            borderRadius: '50%',
                            width: 42 / k,
                            height: 42 / k,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {scene.step}
                        </span>
                      )}
                      {photo.focus.label && (
                        <span style={{backgroundColor: '#ffd166', borderRadius: 10 / k, padding: `${4 / k}px ${14 / k}px`}}>
                          {photo.focus.label}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })()
          ) : (
            mediaEl(photo.url, {
              width: '100%',
              height: '100%',
              objectFit: photo.fit,
              transform: clip ? 'none' : motionCss(scene.motion, progress, zoom),
            })
          )}
        </div>
      )}

      {characters.map((c, i) => {
        // Springy entrance from the nearest side (or up from below when centred).
        const enter = spring({
          frame: frame - (base + 2 + i * 8),
          fps,
          config: {damping: 11, stiffness: 120, mass: 0.7},
        });
        const fromX = c.x < 0.4 ? -L.fromX : c.x > 0.6 ? L.fromX : 0;
        const fromY = fromX === 0 ? 280 : 0;
        const speaking = hasDialogue && speakingId !== null && speakingId === c.characterId;
        const quiet = hasDialogue && speakingId !== null && !speaking;
        const talk = speaking ? Math.abs(Math.sin(frame / 2.4)) : 0;
        const idle = Math.sin((frame + i * 11) / 9) * (speaking ? 2 : 5);
        const size = unit * c.scale;
        const scale = (1 + talk * 0.035) * (quiet ? 0.97 : 1);
        const color = SPEAKER_COLORS[i % SPEAKER_COLORS.length];
        return (
          <Fragment key={c.id}>
          {hasDialogue && (
            <div
              style={{
                position: 'absolute',
                left: c.x * width - size * 0.28,
                width: size * 0.56,
                bottom: L.barBottom,
                height: 14,
                borderRadius: '50%',
                backgroundColor: color,
                opacity: speaking ? 0.95 : 0.3,
                transform: `scaleX(${speaking ? 1.1 : 0.9})`,
              }}
            />
          )}
          <Img
            src={c.url!}
            style={{
              position: 'absolute',
              width: size,
              height: size,
              objectFit: 'contain',
              left: c.x * width - size / 2,
              bottom: L.charBottom,
              opacity: Math.min(1, enter * 2),
              transformOrigin: '50% 100%',
              transform: `translate(${(1 - enter) * fromX}px, ${(1 - enter) * fromY + idle - talk * 10}px) scale(${scale})`,
            }}
          />
          </Fragment>
        );
      })}

      <div
        style={{
          position: 'absolute',
          left: L.titleSide,
          right: L.titleSide,
          top: L.titleTop,
          textAlign: 'center',
          color: scene.textColor,
          fontSize: L.titleSize,
          fontWeight: 800,
          opacity: fade,
          transform: `translateY(${rise}px)`,
          textShadow: '0 2px 12px rgba(0,0,0,0.6)',
        }}
      >
        {scene.title}
      </div>

      {captions && captionText && (
        <div
          style={{
            position: 'absolute',
            left: L.capSide,
            right: L.capSide,
            bottom: L.capBottom,
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <span
            style={{
              color: '#ffffff',
              fontSize: L.capSize,
              lineHeight: 1.3,
              textAlign: 'center',
              padding: '10px 20px',
              borderRadius: 14,
              backgroundColor: 'rgba(0,0,0,0.45)',
            }}
          >
            {speakerChip && (
              <b
                style={{
                  backgroundColor: speakerChip.color,
                  color: '#111111',
                  borderRadius: 10,
                  padding: '2px 12px',
                  marginRight: 12,
                  fontSize: L.chipSize,
                }}
              >
                {speakerChip.name}
              </b>
            )}
            {captionText}
          </span>
        </div>
      )}

      {dim > 0 && <AbsoluteFill style={{backgroundColor: `rgba(0,0,0,${dim})`}} />}

      {scene.audioUrl && <Html5Audio src={scene.audioUrl} />}

      {timeline.map((t) =>
        t.line.audioUrl ? (
          <Sequence key={t.line.id} from={t.startFrame} durationInFrames={Math.max(1, t.endFrame - t.startFrame + 6)}>
            <Html5Audio src={t.line.audioUrl} />
          </Sequence>
        ) : null,
      )}
    </AbsoluteFill>
  );
};

export const VideoFromPlan: React.FC<{plan: Plan; watermark?: boolean}> = ({plan, watermark}) => {
  const total = planDurationInFrames(plan);
  const track = plan.music ? MUSIC_TRACKS.find((t) => t.id === plan.music?.trackId) : undefined;
  const captions = plan.captions !== false;
  const fadeIn = Math.max(1, Math.min(30, Math.floor(total / 4)));
  const fadeOut = Math.max(1, Math.min(60, Math.floor(total / 4)));
  const musicVolume = plan.music?.volume ?? 0;

  let from = 0;
  return (
    <AbsoluteFill style={{backgroundColor: '#000000', overflow: 'hidden'}}>
      {plan.scenes.map((scene, i) => {
        const durationInFrames = Math.max(1, Math.round(scene.durationSec * plan.fps));
        const start = from;
        from += durationInFrames;
        // A scene stays visible a little longer so the next one can slide in over it.
        const extra = i < plan.scenes.length - 1 ? TRANSITION_FRAMES : 0;
        return (
          <Sequence key={scene.id} from={start} durationInFrames={durationInFrames + extra}>
            <SceneView scene={scene} durationInFrames={durationInFrames} isFirst={i === 0} captions={captions} />
          </Sequence>
        );
      })}

      {track && (
        <Html5Audio
          src={staticFile(`music/${track.file}`)}
          loop
          loopVolumeCurveBehavior="extend"
          volume={(f) =>
            musicVolume *
            interpolate(f, [0, fadeIn, total - fadeOut, total], [0, 1, 1, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            })
          }
        />
      )}
      {watermark && (
        <div
          style={{
            position: 'absolute',
            ...(plan.height > plan.width
              ? {left: 0, right: 0, textAlign: 'center' as const, top: Math.round(plan.height * 0.07)}
              : {right: Math.round(plan.height * 0.03), bottom: Math.round(plan.height * 0.03)}),
            color: '#ffffff',
            opacity: 0.8,
            fontFamily: 'Arial, Helvetica, sans-serif',
            fontWeight: 700,
            fontSize: Math.round(Math.min(plan.width, plan.height) * 0.045),
            textShadow: '0 2px 6px rgba(0,0,0,0.7)',
          }}
        >
          Made with Imanovera
        </div>
      )}
    </AbsoluteFill>
  );
};
