import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import OpenAI from 'openai'

const app = express()
const port = Number(process.env.PORT || 8787)
const allowedOrigin = process.env.ALLOWED_ORIGIN || '*'

// OpenAI key stays on the server, not inside the extension popup.
const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

app.use(
  cors({
    origin: allowedOrigin === '*' ? true : allowedOrigin,
  }),
)
app.use(express.json({ limit: '1mb' }))

app.get('/api/health', (_request, response) => {
  response.json({
    ok: true,
    provider: 'openai',
    port,
  })
})

// The extension sends job + resume data here and the server returns AI text.
app.post('/api/ai/generate', async (request, response) => {
  try {
    if (!process.env.OPENAI_API_KEY) {
      response.status(500).json({
        error: 'OPENAI_API_KEY is missing on the server',
      })
      return
    }

    const { tool, instruction, candidateName, candidateSkills, resumeText, job } =
      request.body ?? {}

    const prompt = `Task: ${instruction}

Candidate name: ${candidateName}
Candidate skills: ${Array.isArray(candidateSkills) ? candidateSkills.join(', ') : ''}
Resume:
${resumeText}

Job title: ${job?.title ?? ''}
Company: ${job?.company ?? ''}
Location: ${job?.location ?? ''}
Job description:
${job?.description ?? ''}

Requested tool: ${tool}`

    const aiResponse = await client.responses.create({
      model: process.env.OPENAI_MODEL || 'gpt-5',
      input: [
        {
          role: 'system',
          content: [
            {
              type: 'input_text',
              text: 'You are an expert career copilot. Be specific, concise, and useful. Output plain text only.',
            },
          ],
        },
        {
          role: 'user',
          content: [
            {
              type: 'input_text',
              text: prompt,
            },
          ],
        },
      ],
    })

    response.json({
      output: aiResponse.output_text ?? '',
    })
  } catch (error) {
    console.error('AI generation failed', error)
    response.status(500).json({
      error: 'AI generation failed',
    })
  }
})

app.listen(port, () => {
  console.log(`JobCopilot backend listening on http://localhost:${port}`)
})
