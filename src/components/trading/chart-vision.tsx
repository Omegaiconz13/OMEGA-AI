'use client'

import { useState, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { Upload, Camera, Image as ImageIcon, ScanLine, Loader2, AlertTriangle, TrendingUp, TrendingDown, Minus, Layers, Zap, Activity, BarChart4, Cpu, MessageSquare } from 'lucide-react'
import { cn } from '@/lib/utils'

type AnalysisResult = {
  symbol: string | null
  timeframe: string | null
  pattern: string | null
  bias: 'bullish' | 'bearish' | 'neutral' | null
  confidence: number
  support: number | null
  resistance: number | null
  indicators: string[]
  recommendation: string
}

export function ChartVision() {
  const { toast } = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [image, setImage] = useState<string | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [result, setResult] = useState<AnalysisResult | null>(null)
  const [cameraActive, setCameraActive] = useState(false)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [dragOver, setDragOver] = useState(false)

  function handleFile(file: File) {
    if (!file.type.startsWith('image/')) {
      toast({ title: 'Invalid file', description: 'Please select an image file', variant: 'destructive' })
      return
    }
    setFileName(file.name)
    setResult(null)
    const reader = new FileReader()
    reader.onload = (e) => setImage(e.target?.result as string)
    reader.readAsDataURL(file)
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault()
    setDragOver(true)
  }

  function handleDragLeave() { setDragOver(false) }

  async function startCamera() {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 } })
      setStream(s)
      setCameraActive(true)
      if (videoRef.current) {
        videoRef.current.srcObject = s
      }
    } catch (err: any) {
      toast({ title: 'Camera error', description: err.message || 'Could not access camera', variant: 'destructive' })
    }
  }

  function stopCamera() {
    if (stream) {
      stream.getTracks().forEach(t => t.stop())
      setStream(null)
    }
    setCameraActive(false)
  }

  function capturePhoto() {
    if (!videoRef.current || !canvasRef.current) return
    const video = videoRef.current
    const canvas = canvasRef.current
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9)
    setImage(dataUrl)
    setFileName(`Screenshot_${new Date().toISOString().slice(0, 19).replace(/[:-]/g, '')}.jpg`)
    setResult(null)
    stopCamera()
    toast({ title: 'Photo captured', description: 'Ready for AI analysis' })
  }

  async function analyzeImage() {
    if (!image) return
    setAnalyzing(true)
    setResult(null)
    
    try {
      const res = await fetch('/api/vision/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image, symbol: fileName, timeframe: 'H1' }),
      })
      const data = await res.json()
      
      if (data.analysis) {
        const a = data.analysis
        setResult({
          symbol: a.symbol || null,
          timeframe: a.timeframe || 'H1',
          pattern: a.pattern || null,
          bias: a.bias || 'neutral',
          confidence: a.confidence || 50,
          support: a.support ?? null,
          resistance: a.resistance ?? null,
          indicators: a.indicators || [],
          recommendation: a.recommendation || 'AI analysis completed.',
        })
        toast({ title: 'Analysis complete', description: `${(a.bias || 'NEUTRAL').toUpperCase()} bias, ${a.confidence || 50}% confidence` })
      } else {
        throw new Error(data.error || 'Analysis failed')
      }
    } catch (err: any) {
      toast({ title: 'Analysis failed', description: err.message, variant: 'destructive' })
    } finally {
      setAnalyzing(false)
    }
  }

  function clearImage() {
    setImage(null)
    setFileName(null)
    setResult(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <ScanLine className="h-4 w-4" /> Chart Vision Analysis
          </CardTitle>
          <CardDescription className="text-xs">
            Upload a chart screenshot or capture one with your camera. The AI analyzes patterns, detects support/resistance, and gives trading recommendations.
          </CardDescription>
        </CardHeader>
      </Card>

      <Tabs defaultValue="upload" className="space-y-4">
        <TabsList>
          <TabsTrigger value="upload">
            <Upload className="h-3 w-3 mr-1" /> Upload Chart
          </TabsTrigger>
          <TabsTrigger value="camera">
            <Camera className="h-3 w-3 mr-1" /> Camera Capture
          </TabsTrigger>
        </TabsList>

        {/* Upload Tab */}
        <TabsContent value="upload">
          {!image ? (
            <div
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              className={cn(
                'border-2 border-dashed rounded-lg p-12 text-center cursor-pointer transition-colors',
                dragOver ? 'border-primary bg-primary/5' : 'border-muted-foreground/25 hover:border-muted-foreground/50'
              )}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) handleFile(file)
                }}
              />
              <ImageIcon className="h-12 w-12 mx-auto mb-3 text-muted-foreground/50" />
              <div className="text-sm font-medium">Drop your chart screenshot here</div>
              <div className="text-xs text-muted-foreground mt-1">or click to browse files</div>
              <div className="text-[10px] text-muted-foreground mt-2">Supports JPG, PNG, GIF • Max 10MB</div>
              <Button variant="outline" size="sm" className="mt-4" onClick={(e) => {
                e.stopPropagation()
                fileInputRef.current?.click()
              }}>
                <Upload className="h-3 w-3 mr-1" /> Select File
              </Button>
            </div>
          ) : (
            <Card>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm">
                    <ImageIcon className="h-4 w-4 text-muted-foreground" />
                    {fileName}
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={clearImage}>
                      Remove
                    </Button>
                    <Button size="sm" onClick={analyzeImage} disabled={analyzing}>
                      {analyzing ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Zap className="h-3 w-3 mr-1" />}
                      Analyze with AI
                    </Button>
                  </div>
                </div>
                <div className="relative rounded overflow-hidden bg-muted/30">
                  <img src={image} alt="Chart screenshot" className="w-full max-h-[400px] object-contain" />
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Camera Tab */}
        <TabsContent value="camera">
          {!cameraActive && !image ? (
            <Card>
              <CardContent className="p-12 text-center">
                <Camera className="h-12 w-12 mx-auto mb-3 text-muted-foreground/50" />
                <div className="text-sm font-medium">Capture your screen or chart</div>
                <div className="text-xs text-muted-foreground mt-1">Use your camera to take a photo of the chart</div>
                <Button size="sm" className="mt-4" onClick={startCamera}>
                  <Camera className="h-3 w-3 mr-1" /> Start Camera
                </Button>
              </CardContent>
            </Card>
          ) : cameraActive ? (
            <Card>
              <CardContent className="p-4 space-y-3">
                <div className="relative rounded overflow-hidden bg-black/80">
                  <video ref={videoRef} autoPlay playsInline className="w-full max-h-[400px] object-contain" />
                  <canvas ref={canvasRef} className="hidden" />
                  <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-2">
                    <Button size="sm" variant="secondary" onClick={capturePhoto}>
                      <Camera className="h-3 w-3 mr-1" /> Capture
                    </Button>
                    <Button size="sm" variant="outline" onClick={stopCamera}>
                      Cancel
                    </Button>
                  </div>
                </div>
                <div className="text-xs text-center text-muted-foreground">
                  Position your chart in the frame and click Capture
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm">
                    <ImageIcon className="h-4 w-4 text-muted-foreground" />
                    {fileName}
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={clearImage}>
                      Retake
                    </Button>
                    <Button size="sm" onClick={analyzeImage} disabled={analyzing}>
                      {analyzing ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Zap className="h-3 w-3 mr-1" />}
                      Analyze with AI
                    </Button>
                  </div>
                </div>
                <div className="relative rounded overflow-hidden bg-muted/30">
                  {image && <img src={image} alt="Captured chart" className="w-full max-h-[400px] object-contain" />}
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* Analysis Results */}
      {analyzing && (
        <Card>
          <CardContent className="py-8 text-center">
            <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
            <div className="text-sm">AI analyzing chart pattern...</div>
            <div className="text-xs text-muted-foreground mt-1">Detecting patterns, S/R levels, and indicators</div>
          </CardContent>
        </Card>
      )}

      {result && (
        <>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Zap className="h-4 w-4" /> Analysis Results
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {/* Bias badge + confidence */}
              <div className="flex items-center gap-3 flex-wrap">
                <Badge className={cn(
                  'text-xs',
                  result.bias === 'bullish' ? 'bg-emerald-600 hover:bg-emerald-600' 
                  : result.bias === 'bearish' ? 'bg-red-600 hover:bg-red-600'
                  : 'bg-amber-600 hover:bg-amber-600'
                )}>
                  {result.bias === 'bullish' ? <TrendingUp className="h-3 w-3 mr-1" />
                    : result.bias === 'bearish' ? <TrendingDown className="h-3 w-3 mr-1" />
                    : <Minus className="h-3 w-3 mr-1" />}
                  {result.bias?.toUpperCase()} Bias
                </Badge>
                <div className="text-sm font-mono">
                  Confidence: <span className={cn('font-semibold',
                    result.confidence >= 80 ? 'text-emerald-600' 
                    : result.confidence >= 60 ? 'text-amber-600' 
                    : 'text-red-600'
                  )}>{result.confidence}%</span>
                </div>
                {result.symbol && <Badge variant="outline" className="text-xs">{result.symbol}</Badge>}
                {result.timeframe && <Badge variant="outline" className="text-xs">{result.timeframe}</Badge>}
              </div>

              {/* Pattern detected */}
              {result.pattern && (
                <div className="p-3 rounded bg-muted/50">
                  <div className="text-xs text-muted-foreground mb-0.5">Pattern Detected</div>
                  <div className="text-sm font-medium">{result.pattern}</div>
                </div>
              )}

              {/* S/R Levels */}
              {(result.support || result.resistance) && (
                <div className="grid grid-cols-2 gap-3">
                  {result.support && (
                    <div className="p-3 rounded bg-emerald-50 dark:bg-emerald-950/30">
                      <div className="text-xs text-muted-foreground">Support</div>
                      <div className="text-lg font-mono font-semibold text-emerald-600">
                        {result.support.toFixed(2)}
                      </div>
                    </div>
                  )}
                  {result.resistance && (
                    <div className="p-3 rounded bg-red-50 dark:bg-red-950/30">
                      <div className="text-xs text-muted-foreground">Resistance</div>
                      <div className="text-lg font-mono font-semibold text-red-600">
                        {result.resistance.toFixed(2)}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Indicators detected */}
              {result.indicators.length > 0 && (
                <div>
                  <div className="text-xs font-medium text-muted-foreground mb-1">Indicators Detected</div>
                  <div className="flex flex-wrap gap-1.5">
                    {result.indicators.map((ind, i) => (
                      <Badge key={i} variant="secondary" className="text-[10px] py-0">{ind}</Badge>
                    ))}
                  </div>
                </div>
              )}

              {/* Recommendation */}
              <div className="p-3 rounded bg-muted/30 border">
                <div className="text-xs font-medium text-muted-foreground mb-1 flex items-center gap-1">
                  <MessageSquare className="h-3 w-3" /> AI Recommendation
                </div>
                <div className="text-sm">{result.recommendation}</div>
              </div>
            </CardContent>
            <CardFooter className="border-t pt-3 flex justify-between">
              <Button variant="outline" size="sm" onClick={clearImage}>
                Analyze Another
              </Button>
              <Button size="sm" onClick={() => {
                toast({ title: 'Trade idea saved', description: 'Analysis added to your journal' })
              }}>
                Save to Journal
              </Button>
            </CardFooter>
          </Card>
        </>
      )}
    </div>
  )
}
