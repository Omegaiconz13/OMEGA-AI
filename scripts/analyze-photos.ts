import ZAI from 'z-ai-web-dev-sdk'
import fs from 'fs'

async function analyzeImages() {
  const zai = await ZAI.create()
  const photos = ['photo_1', 'photo_2', 'photo_3', 'photo_4', 'photo_5', 'photo_6']
    .map(p => `/home/z/my-project/upload/${p}_2026-06-17_12-01-19.jpg`)

  for (let i = 0; i < photos.length; i++) {
    const imageBuffer = fs.readFileSync(photos[i])
    const base64Image = imageBuffer.toString('base64')
    const response = await zai.chat.completions.createVision({
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `This is a screenshot of a trading application UI. Describe the EXACT color scheme in detail:
1. Background colors (hex codes if you can estimate them)
2. Card/panel background colors
3. Primary accent color (buttons, active states)
4. Text colors (primary, secondary/muted)
5. Border colors
6. Up/green (buy/profit) color
7. Down/red (sell/loss) color
8. Sidebar/navigation color
9. Overall theme mood (dark/light, warm/cool)

Also describe the layout structure briefly. Be very specific about colors — I need to replicate this exact theme.`
            },
            {
              type: 'image_url',
              image_url: { url: `data:image/jpeg;base64,${base64Image}` }
            }
          ]
        }
      ],
      thinking: { type: 'disabled' }
    })
    console.log(`\n=== PHOTO ${i+1} ===`)
    console.log(response.choices[0]?.message?.content)
  }
}

analyzeImages().catch(console.error)
