// Symbols from the approved file-icon reference. The page, colour and label stay shared.
export const FILE_MARKS: Record<string, string> = {
  // Lesson types (lib/lessonMode) and self-practice (lib/itemKind), the same drawings as in UiIcon.
  "online": "<g transform=\"scale(.75)\" stroke-width=\"2.5\"><rect x=\"5\" y=\"6\" width=\"22\" height=\"15\" rx=\"2.5\"/><path d=\"M2.5 26h27\"/><circle cx=\"16\" cy=\"11.6\" r=\"2.3\"/><path d=\"M11.8 18c.6-2.2 2.2-3.2 4.2-3.2s3.6 1 4.2 3.2\"/></g>",
  "devices": "<g transform=\"scale(.75)\" stroke-width=\"2.5\"><rect x=\"4\" y=\"5\" width=\"16\" height=\"22\" rx=\"2.5\"/><path d=\"M10.5 23.5h3\"/><path d=\"M24 12h2.5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H24\"/><path d=\"M25 23.5h.5\"/></g>",
  "printouts": "<g transform=\"scale(.75)\" stroke-width=\"2.5\"><path d=\"M9 12V4.5h14V12\"/><path d=\"M9 23H6a2.5 2.5 0 0 1-2.5-2.5v-6A2.5 2.5 0 0 1 6 12h20a2.5 2.5 0 0 1 2.5 2.5v6A2.5 2.5 0 0 1 26 23h-3\"/><rect x=\"9\" y=\"18.5\" width=\"14\" height=\"9\" rx=\"1\"/><path d=\"M12.5 22.2h7M12.5 24.8h4\"/></g>",
  "game": "<path d=\"M7.5 7.5h9a4.5 4.5 0 0 1 4.4 5.5l-.8 3.9a2.3 2.3 0 0 1-3.9 1.1l-1.7-1.8h-5l-1.7 1.8a2.3 2.3 0 0 1-3.9-1.1L3.1 13A4.5 4.5 0 0 1 7.5 7.5z\"></path><path d=\"M8 10.8v3.4M6.3 12.5h3.4\"></path><circle cx=\"15.6\" cy=\"11.4\" r=\"1\" fill=\"currentColor\" stroke=\"none\"></circle><circle cx=\"17.4\" cy=\"13.6\" r=\"1\" fill=\"currentColor\" stroke=\"none\"></circle>",
  "lesson": "<rect x=\"3.5\" y=\"4\" width=\"17\" height=\"11\" rx=\"2\"/><path d=\"M7 8.3h6.5M7 11.3h4\"/><path d=\"M8.5 15 7 20M15.5 15l1.5 5\"/>",
  "task": "<path d=\"M4.5 6.8l1.6 1.6 2.9-3M12 6.8h7.5M4.5 12.3l1.6 1.6 2.9-3M12 12.3h7.5M12 17.8h7.5\"></path><rect x=\"4.7\" y=\"16\" width=\"3.6\" height=\"3.6\" rx=\".9\"></rect>",
  "doc": "<path d=\"M13.5 20.5H6.5A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 17 5v4.5\"/><path d=\"M8.3 8h5.4M8.3 11.4h3.4\"/><circle cx=\"17.3\" cy=\"14.2\" r=\"2.2\"/><path d=\"M13.4 20.5a3.9 3.9 0 0 1 7.8 0\"/>",
  "slides": "<path d=\"M7 4.5h12A1.5 1.5 0 0 1 20.5 6v8.5\"></path><rect x=\"3.5\" y=\"7.5\" width=\"14\" height=\"11\" rx=\"1.5\"></rect><path d=\"M9.3 10.6v4.8l4-2.4z\"></path>",
  "flash": "<path d=\"M9.6 4l8.7 2.3a1.5 1.5 0 0 1 1 1.8L17 17\"></path><rect x=\"3.5\" y=\"7\" width=\"11\" height=\"13.5\" rx=\"1.5\"></rect><path d=\"M6.5 13.7h5\"></path>",
  "pd": "<path d=\"M12 6.5C10 5.2 7.5 4.5 4 4.5v13c3.5 0 6 .7 8 2 2-1.3 4.5-2 8-2v-13c-3.5 0-6 .7-8 2zM12 6.5v13\"></path><path d=\"M15 5.4v5.1l1.4-1.1 1.4 1.1V4.8\"></path>",
  "pdf": "<path d=\"M6.5 3.5h7.6L18.5 8v11a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5z\"/><path d=\"M13.8 3.7V8.2h4.5\"/><path d=\"M8.3 12.2h7.4M8.3 15.6h4.6\"/><path d=\"M7.6 15.6h8.8\" stroke-width=\"3.4\" stroke-opacity=\".3\"/>",
  "storyboard": "<rect x=\"3\" y=\"5.5\" width=\"8\" height=\"7\" rx=\"1.2\"></rect><rect x=\"13\" y=\"5.5\" width=\"8\" height=\"7\" rx=\"1.2\"></rect><path d=\"M3.5 16h7M13.5 16h7M3.5 19h4.5M13.5 19h4.5\"></path>",
  "file": "<path d=\"M16.6 8.4l-6.9 6.9a2 2 0 0 1-2.8-2.8l7.3-7.3a3.4 3.4 0 0 1 4.8 4.8l-7.6 7.6a4.8 4.8 0 0 1-6.8-6.8L11.2 4.2\"></path>",
  "design": "<circle cx=\"8.3\" cy=\"8.3\" r=\"3.8\"/><rect x=\"12.7\" y=\"12.7\" width=\"7.3\" height=\"7.3\" rx=\"1.4\"/><path d=\"M8.3 13.4l3.9 6.6H4.4z\"/><path d=\"M16.4 3.6v5.4M13.7 6.3h5.4\"/>",
  "image": "<rect x=\"3.5\" y=\"5\" width=\"17\" height=\"14\" rx=\"2\"></rect><circle cx=\"9\" cy=\"10\" r=\"1.8\"></circle><path d=\"M4 17.5l5-4.3 3.4 2.9 2.6-2.1 4.5 3.8\"></path>",
  "audio": "<rect x=\"8.8\" y=\"3.5\" width=\"6.4\" height=\"10.5\" rx=\"3.2\"/><path d=\"M5.8 11.3a6.2 6.2 0 0 0 12.4 0M12 17.5v3M9 20.5h6\"/>",
  "video": "<rect x=\"3.5\" y=\"3.8\" width=\"17\" height=\"11.4\" rx=\"2.2\"/><path d=\"M10.6 7.3v4.4l3.7-2.2z\" fill=\"currentColor\"/><path d=\"M3.5 19.5h17\"/><path d=\"M9 17.6v3.8\"/>",
  "link": "<path d=\"M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1\"></path><path d=\"M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1\"></path>",
  "media": "<rect x=\"3.5\" y=\"4.5\" width=\"13\" height=\"11\" rx=\"1.8\"></rect><path d=\"M4 13.5l3.6-3 2.6 2.2 2-1.6 3.8 3.1\"></path><circle cx=\"17\" cy=\"17\" r=\"4\"></circle><path d=\"M16 15.3v3.4l2.8-1.7z\"></path>",
  "homework": "<g transform=\"scale(.75)\" stroke-width=\"2.5\"><path d=\"M16 8.5C13.5 6.5 9.5 6 5 6.5v17.5c4.5-.5 8.5 0 11 2 2.5-2 6.5-2.5 11-2V6.5c-4.5-.5-8.5 0-11 2z\"/><path d=\"M16 8.5V26\"/></g>",
  "exam": "<circle cx=\"12\" cy=\"13.5\" r=\"7\"></circle><path d=\"M12 13.5V9.8M10 3.5h4M12 3.5v3M18 7.5l1.3-1.3\"></path>",
  "practice": "<g transform=\"scale(.75)\" stroke-width=\"2.5\"><path d=\"M16 8.5C13.5 6.5 9.5 6 5 6.5v17.5c4.5-.5 8.5 0 11 2 2.5-2 6.5-2.5 11-2V6.5c-4.5-.5-8.5 0-11 2z\"/><path d=\"M16 8.5V26\"/></g>"
};
