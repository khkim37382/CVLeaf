import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import OpenAI from 'openai';

dotenv.config();

const app = express();
const port = process.env.PORT || 8787;
const model = process.env.MODEL || 'gpt-4.1-mini';
const apiKey = process.env.OPENAI_API_KEY;
const client = apiKey ? new OpenAI({ apiKey }) : null;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/health', (_req, res) => {
  res.json({ ok: true, hasApiKey: Boolean(apiKey), model });
});

function buildInstruction({ mode, role, jobDescription, variations }) {
  const roleLine = role ? `Target role: ${role}.` : '';
  const jdLine = jobDescription ? `Extra context or job description: ${jobDescription}` : '';

  const modeGuidance = {
    shorten: 'Make the bullet tighter and more concise while preserving the core achievement.',
    strengthen: 'Make the bullet stronger, clearer, and more impact-driven without exaggeration.',
    technical: 'Make the bullet more technical and specific, emphasizing tools, methods, and engineering depth.',
    latex_safe: 'Preserve LaTeX syntax exactly where present. Only improve the natural language portions.',
    tailor: 'Tailor the bullet to the provided role and job description while staying truthful.'
  }[mode] || 'Improve the resume bullet.';

  return `You are an expert resume editor for LaTeX resumes in Overleaf.
${modeGuidance}
${roleLine}
${jdLine}
Rules:
- Keep it truthful and specific.
- Preserve all LaTeX commands and escapes if any exist.
- Do not add made-up metrics.
- Output plain text only.
- If the input is a single bullet, return a single bullet line without bullet symbols unless the input already contains one.
- Prefer crisp engineering language.
${variations ? '- Return exactly 3 distinct options as a JSON array of strings.' : '- Return exactly 1 polished option.'}`;
}

function fallbackRewrite(text, mode, variations) {
  const clean = text.trim();
  const shortened = clean
    .replace(/\bvery\b/gi, '')
    .replace(/\breally\b/gi, '')
    .replace(/\bhelped\b/gi, 'supported')
    .replace(/\bworked on\b/gi, 'developed')
    .replace(/\s+/g, ' ')
    .trim();

  const strengthened = shortened
    .replace(/^Developed /i, 'Engineered ')
    .replace(/^Built /i, 'Built ')
    .replace(/^Made /i, 'Designed ');

  const technical = strengthened.includes('Python') ? strengthened : `${strengthened} using robust engineering methods.`;

  if (variations) {
    return [shortened, strengthened, technical];
  }

  return mode === 'technical' ? technical : mode === 'strengthen' ? strengthened : shortened;
}

app.post('/rewrite', async (req, res) => {
  const { text, mode = 'shorten', role = '', jobDescription = '', variations = false } = req.body || {};

  if (!text || typeof text !== 'string') {
    return res.status(400).json({ error: 'Missing text.' });
  }

  if (!client) {
    const result = fallbackRewrite(text, mode, variations);
    return res.json(Array.isArray(result) ? { variations: result } : { result });
  }

  try {
    const instruction = buildInstruction({ mode, role, jobDescription, variations });
    const response = await client.responses.create({
      model,
      input: [
        { role: 'system', content: instruction },
        { role: 'user', content: text }
      ],
      temperature: 0.7
    });

    const outputText = response.output_text?.trim() || '';

    if (variations) {
      let parsed;
      try {
        parsed = JSON.parse(outputText);
      } catch {
        parsed = outputText.split('\n').map(s => s.replace(/^[-\d.\s]+/, '').trim()).filter(Boolean).slice(0, 3);
      }
      return res.json({ variations: parsed });
    }

    return res.json({ result: outputText });
  } catch (error) {
    console.error(error);
    const result = fallbackRewrite(text, mode, variations);
    return res.json(Array.isArray(result) ? { variations: result } : { result, fallback: true });
  }
});

app.listen(port, () => {
  console.log(`ResumeLeaf AI backend listening on http://localhost:${port}`);
});
