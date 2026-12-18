import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { parseLink, videoError, videoFileError, youtubeId } from "@/lib/exerciseVideo";
import { buildBlocks, copyBlocks, newExercise, splitSets, toForm, type BlockData } from "@/lib/workoutForm";

describe("video degli esercizi", () => {
  it.each([
    ["https://www.youtube.com/watch?v=aaaaaaaaaaa&t=10s", "aaaaaaaaaaa"],
    ["youtu.be/bbbbbbbbbbb?si=x", "bbbbbbbbbbb"],
    ["https://m.youtube.com/shorts/ccccccccccc", "ccccccccccc"],
    ["https://www.youtube.com/embed/ddddddddddd", "ddddddddddd"],
    ["https://www.youtube.com/@canale", null],
    ["https://youtube.com.example.com/watch?v=aaaaaaaaaaa", null],
    ["https://www.youtube.com/watch?v=\"><script>", null],
    ["https://vimeo.com/123", null],
  ])("%s", (link, id) => expect(youtubeId(link)).toBe(id));
  it("accetta solo indirizzi web", () => {
    expect(parseLink(" youtu.be/x ")).toBe("https://youtu.be/x");
    for (const bad of ["", "squat", "javascript:alert(1)", "data:text/html,x", "https://", "un link", `https://x.it/${"a".repeat(500)}`]) expect(parseLink(bad)).toBeNull();
    expect(videoError("Squat", { videoUrl: "squat", videoPath: null })).toMatch(/link/);
    expect(videoError("Squat", { videoUrl: "", videoPath: null, uploading: true })).toMatch(/attendi/);
    expect(videoError("Squat", { videoUrl: "", videoPath: null })).toBeNull();
  });
  it("limiti uguali a quelli del bucket", () => {
    const files = import.meta.glob<string>("/supabase/migrations/*_exercise_videos.sql", { query: "?raw", import: "default", eager: true });
    const limit = Number(/'exercise-videos', false, (\d+)/.exec(Object.values(files)[0])![1]);
    expect(videoFileError({ type: "video/mp4", size: limit })).toBeNull();
    expect(videoFileError({ type: "video/mp4", size: limit + 1 })).toMatch(/50 MB/);
    expect(videoFileError({ type: "video/x-msvideo", size: 1 })).toMatch(/Formato/);
  });
  it("il video è dell'esercizio: sta sulla prima riga e segue le copie", () => {
    const row = { video_url: "https://youtu.be/aaaaaaaaaaa", video_path: "c/v.mp4" };
    const e = newExercise("load", "Squat", { video: row });
    const { blocks } = buildBlocks([{ key: "b", title: "A", notes: "", exercises: [{ ...e, groups: splitSets(e) }] }]);
    expect(blocks).toMatchObject([{ exercises: [row, { video_url: null, video_path: null }] }]);
    expect(toForm(copyBlocks(blocks as unknown as BlockData[]))[0].exercises[0]).toMatchObject({ videoUrl: row.video_url, videoPath: row.video_path });
  });
});
