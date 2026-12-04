import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import { TeachItCanvas } from "./TeachItCanvas";

const CodeWorkspace = lazy(() => import("./CodeWorkspace").then(({ CodeWorkspace: workspace }) => ({ default: workspace })));

type DesktopBridge = {
  startRecording: (mimeType: string) => Promise<{ cancelled?: boolean; error?: string }>;
  writeRecordingChunk: (data: ArrayBuffer) => Promise<void>;
  finishRecording: () => Promise<{ filePath: string | null }>;
  cancelRecording: () => Promise<void>;
};

function getDesktopBridge() {
  return (window as Window & { teachItDesktop?: DesktopBridge }).teachItDesktop;
}

function CameraPreview({ stream }: { stream: MediaStream }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoReady, setVideoReady] = useState(false);
  const interaction = useRef<{
    mode: "drag" | "resize";
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    width: number;
    height: number;
  } | null>(null);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [size, setSize] = useState({ width: 240, height: 135 });

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    setVideoReady(false);
    video.srcObject = stream;
    const onReady = () => setVideoReady(true);
    const onEnded = () => setVideoReady(false);
    video.addEventListener("playing", onReady);
    video.addEventListener("loadeddata", onReady);
    stream.getVideoTracks().forEach((track) => track.addEventListener("ended", onEnded));
    void video.play().catch((error: unknown) => {
      console.error("Could not play the TeachIt camera preview.", error);
    });
    return () => {
      video.removeEventListener("playing", onReady);
      video.removeEventListener("loadeddata", onReady);
      stream.getVideoTracks().forEach((track) => track.removeEventListener("ended", onEnded));
    };
  }, [stream]);

  const onFramePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest(".teachit-camera-widget__resize")) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    interaction.current = {
      mode: "drag",
      startX: event.clientX,
      startY: event.clientY,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
    };
    setPosition({ x: rect.left, y: rect.top });
  };

  const onResizePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!rect) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    interaction.current = {
      mode: "resize",
      startX: event.clientX,
      startY: event.clientY,
      offsetX: 0,
      offsetY: 0,
      width: rect.width,
      height: rect.height,
    };
    setPosition({ x: rect.left, y: rect.top });
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const active = interaction.current;
    if (!active) return;
    if (active.mode === "resize") {
      setSize({
        width: Math.max(180, Math.min(600, active.width + event.clientX - active.startX)),
        height: Math.max(100, Math.min(500, active.height + event.clientY - active.startY)),
      });
      return;
    }
    setPosition({
      x: Math.max(8, Math.min(window.innerWidth - active.width - 8, event.clientX - active.offsetX)),
      y: Math.max(8, Math.min(window.innerHeight - active.height - 8, event.clientY - active.offsetY)),
    });
  };

  const stopInteraction = () => { interaction.current = null; };

  return (
    <aside
      className="teachit-camera-widget"
      style={{
        width: size.width,
        height: size.height,
        ...(position ? { left: position.x, top: position.y, bottom: "auto" } : {}),
      }}
      aria-label="Floating camera preview"
      onPointerDown={onFramePointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stopInteraction}
      onPointerCancel={stopInteraction}
    >
      <video ref={videoRef} className="teachit-camera-widget__video" autoPlay playsInline muted />
      {!videoReady && <span className="teachit-camera-widget__status" role="status">Waiting for camera video…</span>}
      <div
        className="teachit-camera-widget__resize"
        role="slider"
        aria-label="Resize camera frame"
        title="Drag to resize"
        onPointerDown={onResizePointerDown}
      />
    </aside>
  );
}

function formatRecorderError(error: unknown, purpose: "camera" | "recording" = "recording") {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return purpose === "camera"
      ? "Camera access is blocked. Allow TeachIt in System Settings → Privacy & Security → Camera, then restart TeachIt."
      : "Recording permission was denied. Allow TeachIt to use Screen Recording and Microphone in macOS Privacy & Security settings.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return purpose === "camera" ? "TeachIt couldn't find a camera. Check that a camera is connected." : "TeachIt couldn't find a microphone or camera device.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return purpose === "camera"
      ? "The camera couldn't start. Close other apps using the camera, then try again."
      : "A camera or microphone is busy. Close other apps using it and try again.";
  }
  return error instanceof Error ? error.message : "TeachIt couldn't start the recording.";
}

export default function App() {
  const [codePanelOpen, setCodePanelOpen] = useState(false);
  const [codePanelWidth, setCodePanelWidth] = useState(500);
  const [darkMode, setDarkMode] = useState(() => {
    try { return window.localStorage.getItem("teachit-theme") === "dark"; }
    catch { return false; }
  });
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [recordingState, setRecordingState] = useState<"idle" | "starting" | "recording" | "stopping">("idle");
  const [recordingNotice, setRecordingNotice] = useState("");
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingTracksRef = useRef<MediaStream[]>([]);
  const recordingWriteRef = useRef<Promise<void>>(Promise.resolve());
  const finalizingRecordingRef = useRef(false);

  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? "dark" : "light";
    try { window.localStorage.setItem("teachit-theme", darkMode ? "dark" : "light"); }
    catch { /* Keep theme switching available if storage is disabled. */ }
  }, [darkMode]);
  useEffect(() => () => {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    recordingTracksRef.current.forEach((stream) => stream.getTracks().forEach((track) => track.stop()));
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }, []);


  const toggleCamera = async () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
      setCameraStream(null);
      return;
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera access is unavailable in this TeachIt session. Restart the Mac app and try again.");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 360 },
          frameRate: { ideal: 24, max: 30 },
        },
        audio: false,
      });
      cameraStreamRef.current = stream;
      setCameraStream(stream);
      setRecordingNotice("");
    } catch (error) {
      setRecordingNotice(formatRecorderError(error, "camera"));
    }
  };

  const finishRecording = async () => {
    if (finalizingRecordingRef.current) return;
    finalizingRecordingRef.current = true;
    const desktop = getDesktopBridge();
    try {
      await recordingWriteRef.current;
      const result = await desktop?.finishRecording();
      const filename = result?.filePath?.split(/[\\/]/).pop();
      setRecordingNotice(filename ? `Recording saved: ${filename}` : "Recording saved.");
    } catch (error) {
      console.error("Could not finish the TeachIt recording.", error);
      await desktop?.cancelRecording().catch(() => undefined);
      setRecordingNotice("TeachIt couldn't save the recording. Check available disk space and try again.");
    } finally {
      recordingTracksRef.current.forEach((stream) => stream.getTracks().forEach((track) => track.stop()));
      recordingTracksRef.current = [];
      recorderRef.current = null;
      recordingWriteRef.current = Promise.resolve();
      finalizingRecordingRef.current = false;
      setRecordingState("idle");
    }
  };

  const stopRecording = () => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") return;
    setRecordingState("stopping");
    recorder.stop();
  };

  const startRecording = async () => {
    const desktop = getDesktopBridge();
    if (!desktop) {
      setRecordingNotice("Screen recording is available in the TeachIt Mac app.");
      return;
    }
    setRecordingNotice("");
    setRecordingState("starting");
    let fileReady = false;
    const acquiredStreams: MediaStream[] = [];
    try {
      // Start this permission request directly from the button gesture; Chromium
      // requires a fresh user activation for getDisplayMedia().
      const windowCapture = navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1200 },
          frameRate: { ideal: 24, max: 30 },
        },
        audio: false,
      });
      const windowStream = await windowCapture;
      acquiredStreams.push(windowStream);

      const microphoneStream = await navigator.mediaDevices.getUserMedia({
        video: false,
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      acquiredStreams.push(microphoneStream);

      const mimeType = [
        "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
        "video/mp4;codecs=avc1,mp4a.40.2",
        "video/mp4",
      ].find((candidate) => MediaRecorder.isTypeSupported(candidate));
      if (!mimeType) {
        throw new Error("MP4 recording isn't supported by this TeachIt build. No recording file was created.");
      }

      const destination = await desktop.startRecording(mimeType);
      if (destination.cancelled) {
        acquiredStreams.forEach((stream) => stream.getTracks().forEach((track) => track.stop()));
        setRecordingState("idle");
        return;
      }
      if (destination.error) throw new Error(destination.error);
      fileReady = true;

      const combinedStream = new MediaStream([
        ...windowStream.getVideoTracks(),
        ...microphoneStream.getAudioTracks(),
      ]);
      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: 2_500_000,
        audioBitsPerSecond: 96_000,
      });
      recordingTracksRef.current = acquiredStreams;
      recordingWriteRef.current = Promise.resolve();
      finalizingRecordingRef.current = false;
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size === 0) return;
        recordingWriteRef.current = recordingWriteRef.current.then(async () => {
          await desktop.writeRecordingChunk(await event.data.arrayBuffer());
        });
        void recordingWriteRef.current.catch((error) => {
          console.error("Could not write the TeachIt recording chunk.", error);
          setRecordingNotice("Recording stopped because TeachIt couldn't write to the selected file.");
          if (recorder.state !== "inactive") recorder.stop();
        });
      };
      recorder.onerror = () => {
        setRecordingNotice("TeachIt encountered an error while recording.");
        if (recorder.state !== "inactive") recorder.stop();
      };
      recorder.onstop = () => { void finishRecording(); };
      windowStream.getVideoTracks()[0].addEventListener("ended", stopRecording, { once: true });
      recorder.start(1000);
      setRecordingState("recording");
    } catch (error) {
      acquiredStreams.forEach((stream) => stream.getTracks().forEach((track) => track.stop()));
      recordingTracksRef.current = [];
      recorderRef.current = null;
      if (fileReady) await desktop.cancelRecording().catch(() => undefined);
      setRecordingState("idle");
      setRecordingNotice(formatRecorderError(error));
    }
  };

  const mediaActions = (
    <>
      <button
        className="teachit-action-button"
        type="button"
        onClick={() => void toggleCamera()}
        title={cameraStream ? "Turn camera off" : "Turn camera on"}
      >
        {cameraStream ? "Camera Off" : "Camera On"}
      </button>
      {recordingState === "recording" || recordingState === "stopping" ? (
        <button className="teachit-action-button teachit-action-button--recording" type="button" onClick={stopRecording}>
          {recordingState === "stopping" ? "Saving…" : "Stop recording"}
        </button>
      ) : (
        <button
          className="teachit-action-button"
          type="button"
          disabled={recordingState === "starting"}
          onClick={() => void startRecording()}
          title="Record the TeachIt window and microphone to an MP4 file"
        >
          {recordingState === "starting" ? "Starting…" : "Record"}
        </button>
      )}
    </>
  );

  return (
    <main className={`whiteboard${darkMode ? " is-dark" : ""}`}>
      <div
        className={`teachit-native-layout${codePanelOpen ? " has-code-panel" : ""}`}
        style={{ "--teachit-code-width": `${codePanelWidth}px` } as CSSProperties}
      >
        <TeachItCanvas
          actions={(
            <div className="teachit-toolbar-actions">
              <button
                className={`teachit-action-button${darkMode ? " is-active" : ""}`}
                type="button"
                aria-pressed={darkMode}
                onClick={() => setDarkMode((enabled) => !enabled)}
                title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              >{darkMode ? "Light mode" : "Dark mode"}</button>
              <button
                className={`teachit-action-button${codePanelOpen ? " is-active" : ""}`}
                type="button"
                aria-pressed={codePanelOpen}
                onClick={() => setCodePanelOpen((open) => !open)}
              >Code</button>
              {mediaActions}
            </div>
          )}
          darkMode={darkMode}
        />
        {codePanelOpen && (
          <Suspense fallback={<aside className="teachit-code-panel teachit-code-loading">Loading code workspace…</aside>}>
            <CodeWorkspace width={codePanelWidth} onWidthChange={setCodePanelWidth} onClose={() => setCodePanelOpen(false)} darkMode={darkMode} />
          </Suspense>
        )}
      </div>
      {cameraStream && <CameraPreview stream={cameraStream} />}
      {recordingNotice && <div className="teachit-recording-notice" role="status" aria-live="polite">{recordingNotice}</div>}
    </main>
  );
}
