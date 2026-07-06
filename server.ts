import express from "express";
import path from "path";
import fs from "fs";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";
import { Document, Packer, Paragraph, TextRun, AlignmentType } from "docx";

// Initialize express app
const app = express();
const PORT = 3000;

// Raise body parser limits for handling large payloads/images
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Helper function to capitalize title (Title Case)
function toTitleCase(str: string): string {
  // Strip any leading numbers and dots (e.g. "23. Ndherek" -> "Ndherek")
  let cleaned = str.trim().replace(/^\d+[\s\.\-]*/, "");
  return cleaned
    .toLowerCase()
    .split(/\s+/)
    .map(word => {
      if (word.length === 0) return "";
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

// REST API endpoint to proxy Google Drive folder listings
app.get("/api/drive/folders", async (req, res) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) {
    return res.status(401).json({ error: "Unauthorized: Missing Google OAuth token" });
  }

  try {
    const url = "https://www.googleapis.com/drive/v3/files?q=mimeType='application/vnd.google-apps.folder'+and+trashed=false&orderBy=name&pageSize=100&fields=files(id,name)";
    const driveResponse = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!driveResponse.ok) {
      const errText = await driveResponse.text();
      return res.status(driveResponse.status).json({ error: `Google API Error: ${errText}` });
    }

    const data = await driveResponse.json();
    res.json(data.files || []);
  } catch (error: any) {
    console.error("Error fetching folders:", error);
    res.status(500).json({ error: error.message });
  }
});

// REST API endpoint to list image files in a folder
app.get("/api/drive/files", async (req, res) => {
  const token = req.headers.authorization?.split(" ")[1];
  const folderId = req.query.folderId as string;

  if (!token) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  if (!folderId) {
    return res.status(400).json({ error: "Missing folderId parameter" });
  }

  try {
    const query = `'${folderId}' in parents and trashed = false and (mimeType contains 'image/' or mimeType = 'application/octet-stream')`;
    const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&orderBy=name&pageSize=1000&fields=files(id,name,mimeType,size)`;
    
    const driveResponse = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!driveResponse.ok) {
      const errText = await driveResponse.text();
      return res.status(driveResponse.status).json({ error: `Google API Error: ${errText}` });
    }

    const data = await driveResponse.json();
    res.json(data.files || []);
  } catch (error: any) {
    console.error("Error fetching files:", error);
    res.status(500).json({ error: error.message });
  }
});

// REST API endpoint to process a single image using Gemini Multimodal OCR
app.post("/api/process-image", async (req, res) => {
  const token = req.headers.authorization?.split(" ")[1];
  const { fileId } = req.body;

  if (!token) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  if (!fileId) {
    return res.status(400).json({ error: "Missing fileId parameter" });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: "GEMINI_API_KEY environment variable is not configured." });
    }

    // 1. Download image from Google Drive
    console.log(`Downloading file ${fileId} from Google Drive...`);
    const downloadResponse = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!downloadResponse.ok) {
      const errText = await downloadResponse.text();
      return res.status(downloadResponse.status).json({ error: `Failed to download image from Drive: ${errText}` });
    }

    const arrayBuffer = await downloadResponse.arrayBuffer();
    const imageBuffer = Buffer.from(arrayBuffer);
    const base64Image = imageBuffer.toString("base64");
    const mimeType = downloadResponse.headers.get("content-type") || "image/jpeg";

    // 2. Initialize Gemini SDK
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });

    // 3. Request Gemini to OCR and parse structured Javanese Catholic hymn
    console.log(`Sending image ${fileId} to Gemini for OCR...`);
    const prompt = `OCR and parse the Javanese/Indonesian hymn book (Kidung Adi) page in this image.
Instructions:
1. Extract the song number if visible (printed in the same size/font next to the title, e.g. "23" or "450"). Look on the left or right of the title.
2. Extract the song title.
3. Determine if this page is a continuation of a song from a previous page (e.g. it has no title, no number, and immediately starts with lyrics/notes). Set "isContinuation" to true in this case.
4. Extract all text segments in sequence. A segment is either:
   - "annotation": labels like "Refren", "Ref.", "Ayat 1", "Koor", "Utawa", "Antara", typically printed in small font to the left or above the music notes.
   - "lyrics": the lyrics of the hymn.
5. Formatting rules for lyrics:
   - Strip out ALL musical notations, solfège notes (like 1 3 . 5 6), chords (C, G, Am), scale/keys (do = F, 4/4), tempo markers, and speed.
   - CRITICAL: Remove all hyphen syllables used for singing notation (e.g., "Ndhe-rek De-wi Ma-ri-a" becomes "Ndherek Dewi Maria"; "pa-da-Mu" becomes "padaMu"). Ensure natural, complete word forms.
   - If a stanza has multiple lines of lyrics, output them as a single "lyrics" segment with lines separated by newlines (\\n).
   - Leave out unrelated text, footnotes, or page numbers at the very bottom.`;

    const modelResponse = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: [
        {
          inlineData: {
            data: base64Image,
            mimeType: mimeType
          }
        },
        prompt
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            songNumber: {
              type: Type.STRING,
              description: "The extracted song number (e.g., '23'), or empty if not present."
            },
            songTitle: {
              type: Type.STRING,
              description: "The song title in UPPERCASE or as-is, or empty if not present."
            },
            isContinuation: {
              type: Type.BOOLEAN,
              description: "True if the page continues an ongoing song from a previous page without introducing a new title/number."
            },
            segments: {
              type: Type.ARRAY,
              description: "The sequence of extracted labels and lyrics blocks.",
              items: {
                type: Type.OBJECT,
                properties: {
                  type: {
                    type: Type.STRING,
                    description: "Must be either 'annotation' or 'lyrics'."
                  },
                  text: {
                    type: Type.STRING,
                    description: "The text content. For 'lyrics', separate lines with \\n and ensure all syllables are joined (no hyphens)."
                  }
                },
                required: ["type", "text"]
              }
            }
          },
          required: ["songNumber", "songTitle", "isContinuation", "segments"]
        }
      }
    });

    const resultText = modelResponse.text?.trim() || "{}";
    const resultJson = JSON.parse(resultText);
    res.json(resultJson);
  } catch (error: any) {
    console.error("Error processing image with Gemini:", error);
    res.status(500).json({ error: error.message });
  }
});

// REST API endpoint to generate .docx and save to Google Drive
app.post("/api/generate-docx", async (req, res) => {
  const token = req.headers.authorization?.split(" ")[1];
  const { songTitle, songNumber, segments, destinationFolderId, settings } = req.body;

  if (!token) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  if (!destinationFolderId) {
    return res.status(400).json({ error: "Missing destinationFolderId" });
  }

  try {
    const finalFont = settings?.fontFamily || "Calibri";
    const finalSize = (settings?.fontSize || 12) * 2; // Size is in half-points (12pt = 24 half-points)
    const spaceAfter = settings?.spaceAfterParagraph !== undefined ? settings.spaceAfterParagraph : 120; // 120 dxa = 6pt

    // Format the title to Title Case or Uppercase
    let formattedTitle = songTitle || "Tanpa Judul";
    if (settings?.titleCase === "titlecase") {
      formattedTitle = toTitleCase(formattedTitle);
    } else if (settings?.titleCase === "uppercase") {
      formattedTitle = formattedTitle.trim().replace(/^\d+[\s\.\-]*/, "").toUpperCase();
    }

    const docChildren: Paragraph[] = [];

    // 1. Add Title (capital, bold, calibri, size 12, middle alignment, space after paragraph)
    const displayTitle = songNumber ? `${songNumber}. ${formattedTitle}` : formattedTitle;
    docChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: spaceAfter },
        children: [
          new TextRun({
            text: displayTitle,
            font: finalFont,
            size: finalSize,
            bold: true,
          }),
        ],
      })
    );

    // 2. Add segments
    for (const segment of segments || []) {
      if (segment.type === "annotation") {
        // Annotation: Left-aligned, italics, NOT bold, NO space after paragraph
        docChildren.push(
          new Paragraph({
            alignment: AlignmentType.LEFT,
            spacing: { after: 0 },
            children: [
              new TextRun({
                text: segment.text,
                font: finalFont,
                size: finalSize,
                italics: true,
                bold: false,
              }),
            ],
          })
        );
      } else if (segment.type === "lyrics") {
        // Lyrics: Middle (centered), italics, NOT bold.
        // space after paragraph for the last line of a stanza, but NO space after for other lines
        const lines = segment.text.split("\n").map((l: string) => l.trim()).filter((l: string) => l.length > 0);
        
        for (let i = 0; i < lines.length; i++) {
          const isLastLine = i === lines.length - 1;
          docChildren.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: isLastLine ? spaceAfter : 0 },
              children: [
                new TextRun({
                  text: lines[i],
                  font: finalFont,
                  size: finalSize,
                  italics: true,
                  bold: false,
                }),
              ],
            })
          );
        }
      }
    }

    // Create document
    const doc = new Document({
      sections: [
        {
          properties: {},
          children: docChildren,
        },
      ],
    });

    // Generate buffer
    const docxBuffer = await Packer.toBuffer(doc);
    const fileName = songNumber ? `${songNumber} - ${formattedTitle}.docx` : `${formattedTitle}.docx`;

    // Check if the file already exists in the destination folder
    console.log(`Checking if file "${fileName}" exists in destination folder...`);
    const searchQuery = `name = '${fileName.replace(/'/g, "\\'")}' and '${destinationFolderId}' in parents and trashed = false`;
    const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(searchQuery)}&fields=files(id)`;
    
    const searchRes = await fetch(searchUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    
    let fileId: string | null = null;
    if (searchRes.ok) {
      const searchData = await searchRes.json();
      if (searchData.files && searchData.files.length > 0) {
        fileId = searchData.files[0].id;
      }
    }

    if (fileId) {
      // Overwrite / update existing file
      console.log(`Overwriting existing file with ID ${fileId}...`);
      const updateUrl = `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`;
      const updateRes = await fetch(updateUrl, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        },
        body: docxBuffer,
      });

      if (!updateRes.ok) {
        const errText = await updateRes.text();
        throw new Error(`Failed to update Drive file: ${errText}`);
      }
    } else {
      // Create new file via Multipart upload
      console.log("Creating new docx file in Google Drive...");
      const metadata = {
        name: fileName,
        parents: [destinationFolderId],
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      };

      const boundary = "boundary_marker_hymn_docx";
      const delimiter = `\r\n--${boundary}\r\n`;
      const closeDelimiter = `\r\n--${boundary}--`;

      const multipartBody = Buffer.concat([
        Buffer.from(delimiter + 'Content-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(metadata) + delimiter),
        Buffer.from('Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document\r\nContent-Transfer-Encoding: base64\r\n\r\n'),
        Buffer.from(docxBuffer.toString("base64")),
        Buffer.from(closeDelimiter)
      ]);

      const createRes = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": `multipart/related; boundary=${boundary}`,
        },
        body: multipartBody,
      });

      if (!createRes.ok) {
        const errText = await createRes.text();
        throw new Error(`Failed to upload docx to Drive: ${errText}`);
      }
    }

    res.json({ success: true, fileName });
  } catch (error: any) {
    console.error("Error generating docx:", error);
    res.status(500).json({ error: error.message });
  }
});

// Configure Vite middleware in development or serve static build in production
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
