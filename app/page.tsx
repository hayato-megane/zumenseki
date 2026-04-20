"use client"

import type React from "react"
import { useState, useRef, useCallback, useEffect } from "react"
import { useRouter } from "next/navigation"

interface Point {
  x: number
  y: number
}

interface AreaResult {
  id: string
  area: number
  unit: string
  points: Point[]
  name: string
  color: string
  textColor?: string
  timestamp: Date
  pageNumber: number
  measurementType: "polygon" | "length"
  length?: number
  height?: number
  textPosition?: Point
  excluded?: boolean
}

interface PDFPage {
  canvas: HTMLCanvasElement
  pageNumber: number
}

interface PageSummary {
  pageNumber: number
  measurementCount: number
  totalArea: number
  unit: string
}

interface PageScale {
  pageNumber: number
  scaleFactor: number
  unit: string
  referencePoints: Point[]
  realDistance: number
  timestamp: Date
}

interface PDFHistory {
  id: string
  name: string
  size: number
  uploadDate: Date
  lastAccessed: Date
  measurementCount: number
}

interface PDFSessionData {
  allMeasurements: AreaResult[]
  pageScales: PageScale[]
  pageNames: { [pageNumber: number]: string }
  unit: string
}

interface VisitorStats {
  uniqueVisitors: number
  totalSessions: number
  todayVisitors: number
  lastVisitDate: string
}

const MEASUREMENT_COLORS = [
  "#22c55e", // green
  "#3b82f6", // blue
  "#f59e0b", // amber
  "#ef4444", // red
  "#8b5cf6", // violet
  "#06b6d4", // cyan
  "#f97316", // orange
  "#84cc16", // lime
]

const COLOR_PALETTE = [
  "#22c55e", // green
  "#3b82f6", // blue
  "#f59e0b", // amber
  "#ef4444", // red
  "#8b5cf6", // violet
  "#06b6d4", // cyan
  "#f97316", // orange
  "#84cc16", // lime
  "#ec4899", // pink
  "#10b981", // emerald
  "#6366f1", // indigo
  "#f43f5e", // rose
  "#14b8a6", // teal
  "#8b5a2b", // brown
  "#6b7280", // gray
  "#000000", // black
]

const TEXT_COLOR_OPTIONS = [
  { value: "#ffffff", label: "白" },
  { value: "#000000", label: "黒" },
  { value: "#ef4444", label: "赤" },
]

export default function PDFAreaCalculator() {
  const router = useRouter()

  // 既存のすべての状態変数
  const [pdfFile, setPdfFile] = useState<File | null>(null)
  const [pdfPages, setPdfPages] = useState<PDFPage[]>([])
  const [currentPage, setCurrentPage] = useState(0)
  const [points, setPoints] = useState<Point[]>([])
  const [scaleFactor, setScaleFactor] = useState(1)
  const [unit, setUnit] = useState("m")
  const [allMeasurements, setAllMeasurements] = useState<AreaResult[]>([])
  const [currentMeasurementName, setCurrentMeasurementName] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [scaleMode, setScaleMode] = useState(false)
  const [scalePoints, setScalePoints] = useState<Point[]>([])
  const [realDistance, setRealDistance] = useState("")
  const [error, setError] = useState("")
  const [xlsxLoaded, setXlsxLoaded] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null)
  const [pageScales, setPageScales] = useState<PageScale[]>([])
  const [jsPDFLoaded, setJsPDFLoaded] = useState(false)
  const [isExporting, setIsExporting] = useState(false)

  // 長さ測定関連の状態
  const [lengthMode, setLengthMode] = useState(false)
  const [lengthPoints, setLengthPoints] = useState<Point[]>([])
  const [heightInput, setHeightInput] = useState("")

  // 測定名編集関連の状態
  const [editingMeasurementId, setEditingMeasurementId] = useState<string | null>(null)
  const [editingMeasurementName, setEditingMeasurementName] = useState("")

  // 色選択関連の状態
  const [colorPickerOpen, setColorPickerOpen] = useState<string | null>(null)
  const [customColor, setCustomColor] = useState("#22c55e")

  // 文字色選択関連の状態
  const [textColorPickerOpen, setTextColorPickerOpen] = useState<string | null>(null)

  // 面積編集関連の状態
  const [editingAreaId, setEditingAreaId] = useState<string | null>(null)
  const [editingAreaValue, setEditingAreaValue] = useState("")

  // 長さ編集関連の状態
  const [editingLengthId, setEditingLengthId] = useState<string | null>(null)
  const [editingLengthValue, setEditingLengthValue] = useState("")

  // ページ名設定関連の状態
  const [pageNames, setPageNames] = useState<{ [pageNumber: number]: string }>({})
  const [editingPageName, setEditingPageName] = useState<number | null>(null)
  const [editingPageNameValue, setEditingPageNameValue] = useState("")

  // 文字ドラッグ関連の状態
  const [draggingTextId, setDraggingTextId] = useState<string | null>(null)
  const [dragOffset, setDragOffset] = useState<Point>({ x: 0, y: 0 })

  // PDF管理関連の状態
  const [pdfHistory, setPdfHistory] = useState<PDFHistory[]>([])
  const [showPdfManager, setShowPdfManager] = useState(false)
  const [deletingPdfId, setDeletingPdfId] = useState<string | null>(null)
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null)

  // 表示制御関連の状態
  const [showMeasurementNames, setShowMeasurementNames] = useState(true)
  const [showAreaValues, setShowAreaValues] = useState(true)

  // パネル最小化関連の状態
  const [isPanelMinimized, setIsPanelMinimized] = useState(false)

  // パネルドラッグ関連の状態
  const [panelPosition, setPanelPosition] = useState({ x: 16, y: 16 })
  const [isDraggingPanel, setIsDraggingPanel] = useState(false)
  const [dragStartPos, setDragStartPos] = useState({ x: 0, y: 0 })

  // 訪問者カウンター関連の状態
  const [visitorStats, setVisitorStats] = useState<VisitorStats>({
    uniqueVisitors: 0,
    totalSessions: 0,
    todayVisitors: 0,
    lastVisitDate: "",
  })

  // ドラッグアンドドロップ関連の状態
  const [isDragOver, setIsDragOver] = useState(false)

  // 現在のページの測定結果を取得
  const currentPageMeasurements = allMeasurements.filter((m) => m.pageNumber === currentPage + 1)

  // ページ別サマリーを生成（除外されていないもののみを合計）
  const pageSummaries: PageSummary[] = pdfPages.map((_, index) => {
    const pageNumber = index + 1
    const pageMeasurements = allMeasurements.filter((m) => m.pageNumber === pageNumber && !m.excluded)
    return {
      pageNumber,
      measurementCount: pageMeasurements.length,
      totalArea: pageMeasurements.reduce((sum, m) => sum + m.area, 0),
      unit: unit,
    }
  })

  // 全ページの合計（除外されていないもののみ）
  const grandTotal = {
    measurementCount: allMeasurements.filter((m) => !m.excluded).length,
    totalArea: allMeasurements.filter((m) => !m.excluded).reduce((sum, m) => sum + m.area, 0),
    unit: unit,
  }

  // 訪問者統計を初期化・更新
  const initializeVisitorStats = useCallback(() => {
    try {
      const today = new Date().toDateString()
      const sessionId = `session-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`

      // ユニーク訪問者ID
      let visitorId = localStorage.getItem("visitor-id")
      if (!visitorId) {
        visitorId = `visitor-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
        localStorage.setItem("visitor-id", visitorId)
      }

      // 統計データを取得
      const savedStats = localStorage.getItem("visitor-stats")
      let stats: VisitorStats = {
        uniqueVisitors: 1,
        totalSessions: 1,
        todayVisitors: 1,
        lastVisitDate: today,
      }

      if (savedStats) {
        try {
          const parsed = JSON.parse(savedStats)
          stats = {
            uniqueVisitors: parsed.uniqueVisitors || 1,
            totalSessions: (parsed.totalSessions || 0) + 1,
            todayVisitors: parsed.lastVisitDate === today ? parsed.todayVisitors || 1 : 1,
            lastVisitDate: today,
          }
        } catch (error) {
          console.warn("訪問者統計の解析に失敗しました:", error)
        }
      }

      // セッションストレージでセッション重複チェック
      const currentSession = sessionStorage.getItem("current-session")
      if (!currentSession) {
        sessionStorage.setItem("current-session", sessionId)

        // 今日初回訪問かチェック
        const lastVisitDate = localStorage.getItem("last-visit-date")
        if (lastVisitDate !== today) {
          localStorage.setItem("last-visit-date", today)
        }
      } else {
        // 既存セッションの場合、セッション数は増やさない
        stats.totalSessions = stats.totalSessions - 1
      }

      // 統計を保存
      localStorage.setItem("visitor-stats", JSON.stringify(stats))
      setVisitorStats(stats)
    } catch (error) {
      console.error("訪問者統計の初期化に失敗しました:", error)
    }
  }, [])

  // ローカルストレージからPDF履歴を読み込み
  const loadPdfHistory = useCallback(() => {
    try {
      const saved = localStorage.getItem("pdf-history")
      if (saved) {
        const parsed = JSON.parse(saved)
        const history = parsed.map((item: any) => ({
          ...item,
          uploadDate: new Date(item.uploadDate),
          lastAccessed: new Date(item.lastAccessed),
        }))
        setPdfHistory(history)
      }
    } catch (error) {
      console.error("PDF履歴の読み込みに失敗しました:", error)
    }
  }, [])

  // ローカルストレージにPDF履歴を保存
  const savePdfHistory = useCallback((history: PDFHistory[]) => {
    try {
      localStorage.setItem("pdf-history", JSON.stringify(history))
    } catch (error) {
      console.error("PDF履歴の保存に失敗しました:", error)
    }
  }, [])

  // PDF履歴から削除
  const deletePdfFromHistory = useCallback(
    (id: string) => {
      const itemToDelete = pdfHistory.find((item) => item.id === id)
      const updatedHistory = pdfHistory.filter((item) => item.id !== id)
      setPdfHistory(updatedHistory)
      savePdfHistory(updatedHistory)

      if (itemToDelete) {
        const sessionKey = `${itemToDelete.name}-${itemToDelete.size}`
        localStorage.removeItem(`pdf-session-${sessionKey}`)
      }

      setDeletingPdfId(null)
    },
    [pdfHistory, savePdfHistory],
  )

  // 履歴からPDFを選択する関数
  const selectPdfFromHistory = useCallback((historyItem: PDFHistory) => {
    const fileInput = document.getElementById("pdf-upload") as HTMLInputElement
    if (fileInput) {
      alert(
        `履歴から「${historyItem.name}」を再開します。\nファイル選択ダイアログから、同じPDFファイルを選択してください。`,
      )
      fileInput.click()
    }
    setShowPdfManager(false)
  }, [])

  // ファイルサイズをフォーマット
  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes"
    const k = 1024
    const sizes = ["Bytes", "KB", "MB", "GB"]
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return Number.parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i]
  }

  // XLSXライブラリを読み込み
  const loadXLSX = useCallback(() => {
    if (typeof window !== "undefined" && !(window as any).XLSX) {
      const script = document.createElement("script")
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"
      script.onload = () => {
        setXlsxLoaded(true)
      }
      script.onerror = () => {
        console.warn("XLSXライブラリの読み込みに失敗しました")
        setXlsxLoaded(false)
      }
      document.head.appendChild(script)
    } else if ((window as any).XLSX) {
      setXlsxLoaded(true)
    }
  }, [])

  // jsPDFライブラリを読み込み
  const loadJsPDF = useCallback(() => {
    if (typeof window !== "undefined" && !(window as any).jspdf) {
      const script = document.createElement("script")
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"
      script.onload = () => {
        setJsPDFLoaded(true)
      }
      script.onerror = () => {
        console.warn("jsPDFライブラリの読み込みに失敗しました")
        setJsPDFLoaded(false)
      }
      document.head.appendChild(script)
    } else if ((window as any).jspdf) {
      setJsPDFLoaded(true)
    }
  }, [])

  // 純粋なJavaScriptでエクセルファイルを生成（フォールバック）
  const generateExcelManually = () => {
    const excelXML = `<?xml version="1.0"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
xmlns:o="urn:schemas-microsoft-com:office:office"
xmlns:x="urn:schemas-microsoft-com:office:excel"
xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
xmlns:html="http://www.w3.org/TR/REC-html40">
<DocumentProperties xmlns="urn:schemas-microsoft-com:office:office">
<Author>PDF面積測定アプリ</Author>
<Created>${new Date().toISOString()}</Created>
</DocumentProperties>
<Styles>
<Style ss:ID="Header">
 <Font ss:Bold="1"/>
</Style>
</Styles>
<Worksheet ss:Name="測定結果">
<Table>
 <Row ss:StyleID="Header">
  <Cell><Data ss:Type="String">測定名</Data></Cell>
  <Cell><Data ss:Type="String">ページ</Data></Cell>
  <Cell><Data ss:Type="String">面積</Data></Cell>
  <Cell><Data ss:Type="String">単位</Data></Cell>
  <Cell><Data ss:Type="String">測定点数</Data></Cell>
  <Cell><Data ss:Type="String">測定日時</Data></Cell>
 </Row>
 ${allMeasurements
   .map(
     (measurement) => `
 <Row>
  <Cell><Data ss:Type="String">${measurement.name}</Data></Cell>
  <Cell><Data ss:Type="Number">${measurement.pageNumber}</Data></Cell>
  <Cell><Data ss:Type="Number">${measurement.area}</Data></Cell>
  <Cell><Data ss:Type="String">${measurement.unit}²</Data></Cell>
  <Cell><Data ss:Type="Number">${measurement.points.length}</Data></Cell>
  <Cell><Data ss:Type="String">${measurement.timestamp.toLocaleString("ja-JP")}</Cell>
 </Row>`,
   )
   .join("")}
 <Row>
  <Cell><Data ss:Type="String">合計</Data></Cell>
  <Cell><Data ss:Type="String"></Data></Cell>
  <Cell><Data ss:Type="Number">${Math.round(grandTotal.totalArea * 100) / 100}</Data></Cell>
  <Cell><Data ss:Type="String">${unit}²</Data></Cell>
  <Cell><Data ss:Type="Number">${grandTotal.measurementCount}</Data></Cell>
  <Cell><Data ss:Type="String"></Data></Cell>
 </Row>
</Table>
</Worksheet>
</Workbook>`

    return excelXML
  }

  // 図面PDFをダウンロード
  const downloadPDF = async () => {
    if (pdfPages.length === 0) {
      setError("ダウンロードする図面がありません")
      return
    }

    setIsExporting(true)
    setError("")

    try {
      if (!jsPDFLoaded || !(window as any).jspdf) {
        setError("PDFライブラリが読み込まれていません。しばらく待ってから再試行してください。")
        setIsExporting(false)
        return
      }

      const { jsPDF } = (window as any).jspdf

      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
      })

      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()
      const margin = 10

      for (let pageIndex = 0; pageIndex < pdfPages.length; pageIndex++) {
        if (pageIndex > 0) {
          pdf.addPage()
        }

        const tempCanvas = document.createElement("canvas")
        const tempCtx = tempCanvas.getContext("2d")

        if (!tempCtx) continue

        const originalCanvas = pdfPages[pageIndex].canvas
        tempCanvas.width = originalCanvas.width
        tempCanvas.height = originalCanvas.height

        tempCtx.drawImage(originalCanvas, 0, 0)

        const pageMeasurements = allMeasurements.filter((m) => m.pageNumber === pageIndex + 1)

        pageMeasurements.forEach((measurement) => {
          if (measurement.measurementType === "length" && measurement.points.length >= 2) {
            tempCtx.strokeStyle = measurement.color
            tempCtx.lineWidth = 3
            tempCtx.beginPath()
            tempCtx.moveTo(measurement.points[0].x, measurement.points[0].y)
            for (let i = 1; i < measurement.points.length; i++) {
              tempCtx.lineTo(measurement.points[i].x, measurement.points[i].y)
            }
            tempCtx.stroke()

            if (showMeasurementNames || showAreaValues) {
              const textPos = measurement.textPosition || {
                x: measurement.points[Math.floor(measurement.points.length / 2)].x,
                y: measurement.points[Math.floor(measurement.points.length / 2)].y - 25,
              }

              const textColorForLength = measurement.textColor || "#ffffff"
              tempCtx.fillStyle = textColorForLength
              tempCtx.strokeStyle = textColorForLength === "#ffffff" ? "#000000" : "#ffffff"
              tempCtx.lineWidth = 2
              tempCtx.font = "bold 16px Arial"
              tempCtx.textAlign = "center"

              let yOffset = 0

              if (showMeasurementNames) {
                tempCtx.strokeText(measurement.name, textPos.x, textPos.y + yOffset)
                tempCtx.fillText(measurement.name, textPos.x, textPos.y + yOffset)
                yOffset += 20
              }

              if (showAreaValues) {
                tempCtx.font = "bold 14px Arial"
                const lengthText = `長さ: ${measurement.length} ${measurement.unit}`
                tempCtx.strokeText(lengthText, textPos.x, textPos.y + yOffset)
                tempCtx.fillText(lengthText, textPos.x, textPos.y + yOffset)
                yOffset += 20

                if (measurement.height && measurement.height > 0) {
                  const areaText = `面積: ${measurement.area} ${measurement.unit}²`
                  tempCtx.strokeText(areaText, textPos.x, textPos.y + yOffset)
                  tempCtx.fillText(areaText, textPos.x, textPos.y + yOffset)
                }
              }
            }
          } else if (measurement.points.length > 2) {
            tempCtx.strokeStyle = measurement.color
            tempCtx.fillStyle = measurement.color + "40"
            tempCtx.lineWidth = 3

            tempCtx.beginPath()
            tempCtx.moveTo(measurement.points[0].x, measurement.points[0].y)
            for (let i = 1; i < measurement.points.length; i++) {
              tempCtx.lineTo(measurement.points[i].x, measurement.points[i].y)
            }
            tempCtx.closePath()
            tempCtx.fill()
            tempCtx.stroke()

            if (showMeasurementNames || showAreaValues) {
              const textPos = measurement.textPosition || {
                x: measurement.points.reduce((sum, p) => sum + p.x, 0) / measurement.points.length,
                y: measurement.points.reduce((sum, p) => sum + p.y, 0) / measurement.points.length - 10,
              }

              const textColorForArea = measurement.textColor || "#ffffff"
              tempCtx.fillStyle = textColorForArea
              tempCtx.strokeStyle = textColorForArea === "#ffffff" ? "#000000" : "#ffffff"
              tempCtx.lineWidth = 2
              tempCtx.font = "bold 16px Arial"
              tempCtx.textAlign = "center"

              let yOffset = 0

              if (showMeasurementNames) {
                tempCtx.strokeText(measurement.name, textPos.x, textPos.y + yOffset)
                tempCtx.fillText(measurement.name, textPos.x, textPos.y + yOffset)
                yOffset += 25
              }

              if (showAreaValues) {
                tempCtx.font = "bold 14px Arial"
                const areaText = `${measurement.area} ${measurement.unit}²`
                tempCtx.strokeText(areaText, textPos.x, textPos.y + yOffset)
                tempCtx.fillText(areaText, textPos.x, textPos.y + yOffset)
              }
            }
          }
        })

        const imgData = tempCanvas.toDataURL("image/jpeg", 0.95)

        const imgAspectRatio = tempCanvas.width / tempCanvas.height
        const availableWidth = pageWidth - margin * 2
        const availableHeight = pageHeight - margin * 2

        let imgWidth = availableWidth
        let imgHeight = availableWidth / imgAspectRatio

        if (imgHeight > availableHeight) {
          imgHeight = availableHeight
          imgWidth = availableHeight * imgAspectRatio
        }

        const imgX = (pageWidth - imgWidth) / 2
        const imgY = margin

        pdf.addImage(imgData, "JPEG", imgX, imgY, imgWidth, imgHeight)
      }

      const fileName = `PDF図面測定結果_${pdfFile?.name?.replace(".pdf", "") || "図面"}_${new Date().toISOString().slice(0, 10)}.pdf`
      pdf.save(fileName)

      setError("")
      alert(`図面PDFをダウンロードしました: ${fileName}`)
    } catch (error) {
      console.error("PDF生成エラー:", error)
      setError("PDFファイルの生成に失敗しました")
    } finally {
      setIsExporting(false)
    }
  }

  // エクセルファイルをダウンロード
  const downloadExcel = async () => {
    if (allMeasurements.length === 0) {
      setError("ダウンロードする測定結果がありません")
      return
    }

    setIsExporting(true)
    setError("")

    try {
      const fileName = `PDF面積測定結果_${pdfFile?.name?.replace(".pdf", "") || "図面"}_${new Date()
        .toISOString()
        .slice(0, 10)}.xlsx`

      if (xlsxLoaded && (window as any).XLSX) {
        const XLSX = (window as any).XLSX

        const workbook = XLSX.utils.book_new()

        const summaryData = [
          ["PDF図面面積測定結果 - サマリー"],
          [""],
          ["ファイル名", pdfFile?.name || "不明"],
          ["測定日時", new Date().toLocaleString("ja-JP")],
          ["総ページ数", pdfPages.length],
          ["総測定数", grandTotal.measurementCount],
          ["総面積", `${Math.round(grandTotal.totalArea * 100) / 100} ${unit}²`],
          [""],
          ["ページ別サマリー"],
          ["ページ", "測定数", "合計面積", "単位"],
          ...pageSummaries.map((summary) => [
            pageNames[summary.pageNumber] || `ページ${summary.pageNumber}`,
            summary.measurementCount,
            Math.round(summary.totalArea * 100) / 100,
            summary.unit + "²",
          ]),
        ]

        const summarySheet = XLSX.utils.aoa_to_sheet(summaryData)
        summarySheet["!cols"] = [{ width: 20 }, { width: 15 }, { width: 15 }, { width: 10 }]
        XLSX.utils.book_append_sheet(workbook, summarySheet, "サマリー")

        const detailData = [
          ["測定名", "ページ", "面積", "単位"],
          ...allMeasurements.map((measurement) => [
            measurement.name,
            pageNames[measurement.pageNumber] || `ページ${measurement.pageNumber}`,
            measurement.area,
            measurement.unit + "²",
          ]),
        ]
        const detailSheet = XLSX.utils.aoa_to_sheet(detailData)
        detailSheet["!cols"] = [{ width: 25 }, { width: 15 }, { width: 12 }, { width: 8 }]
        XLSX.utils.book_append_sheet(workbook, detailSheet, "全測定結果")

        for (let pageNum = 1; pageNum <= pdfPages.length; pageNum++) {
          const pageMeasurements = allMeasurements.filter((m) => m.pageNumber === pageNum)

          if (pageMeasurements.length > 0) {
            const currentSheetPageName = pageNames[pageNum] || `ページ${pageNum}`
            const pageData = [
              [`${currentSheetPageName} 測定結果`],
              [""],
              ["測定名", "面積", "単位"],
              ...pageMeasurements.map((measurement) => [measurement.name, measurement.area, measurement.unit + "²"]),
              [""],
              ["ページ合計", Math.round(pageMeasurements.reduce((sum, m) => sum + m.area, 0) * 100) / 100, unit + "²"],
            ]

            const pageSheet = XLSX.utils.aoa_to_sheet(pageData)
            pageSheet["!cols"] = [{ width: 25 }, { width: 12 }, { width: 8 }]
            XLSX.utils.book_append_sheet(workbook, pageSheet, currentSheetPageName.substring(0, 31))
          }
        }

        const excelBuffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" })
        const blob = new Blob([excelBuffer], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        })

        const link = document.createElement("a")
        const url = URL.createObjectURL(blob)
        link.href = url
        link.download = fileName
        link.style.display = "none"
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        URL.revokeObjectURL(url)

        setError("")
        alert(`エクセルファイルをダウンロードしました: ${fileName}`)
      } else {
        const excelXML = generateExcelManually()
        const blob = new Blob([excelXML], {
          type: "application/vnd.ms-excel",
        })

        const link = document.createElement("a")
        const url = URL.createObjectURL(blob)
        link.href = url
        link.download = fileName.replace(".xlsx", ".xls")
        link.style.display = "none"
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        URL.revokeObjectURL(url)

        setError("")
        alert(`エクセルファイル(互換形式)をダウンロードしました: ${fileName.replace(".xlsx", ".xls")}`)
      }
    } catch (error) {
      console.error("エクセル出力エラー:", error)
      setError("エクセルファイルの生成に失敗しました。CSVファイルをお試しください。")
    } finally {
      setIsExporting(false)
    }
  }

  // CSVファイルをダウンロード
  const downloadCSV = () => {
    if (allMeasurements.length === 0) {
      setError("ダウンロードする測定結果がありません")
      return
    }

    try {
      const csvData = [
        ["測定名", "ページ", "面積", "単位", "測定点数", "測定日時"],
        ...allMeasurements.map((measurement) => [
          measurement.name,
          measurement.pageNumber,
          measurement.area,
          measurement.unit + "²",
          measurement.points.length,
          measurement.timestamp.toLocaleString("ja-JP"),
        ]),
        [""],
        ["合計", "", Math.round(grandTotal.totalArea * 100) / 100, unit + "²", grandTotal.measurementCount, ""],
      ]

      const csvContent = csvData.map((row) => row.map((cell) => `"${cell}"`).join(",")).join("\n")

      const bom = "\uFEFF"
      const blob = new Blob([bom + csvContent], { type: "text/csv;charset=utf-8;" })

      const link = document.createElement("a")
      const url = URL.createObjectURL(blob)
      link.setAttribute("href", url)
      link.setAttribute(
        "download",
        `PDF面積測定結果_${pdfFile?.name?.replace(".pdf", "") || "図面"}_${new Date().toISOString().slice(0, 10)}.csv`,
      )
      link.style.visibility = "hidden"
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)

      setError("")
      alert("CSVファイルをダウンロードしました")
    } catch (error) {
      console.error("CSV出力エラー:", error)
      setError("CSVファイルの生成に失敗しました")
    }
  }

  // PDF.jsを動的にロード
  const loadPDFJS = async () => {
    if (typeof window !== "undefined" && !(window as any).pdfjsLib) {
      const script = document.createElement("script")
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"
      script.onload = () => {
        ;(window as any).pdfjsLib.GlobalWorkerOptions.workerSrc =
          "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"
      }
      document.head.appendChild(script)

      return new Promise((resolve) => {
        script.onload = resolve
      })
    }
  }

  // PDFを画像に変換
  const convertPDFToImages = async (file: File) => {
    await loadPDFJS()

    const arrayBuffer = await file.arrayBuffer()
    const pdf = await (window as any).pdfjsLib.getDocument({ data: arrayBuffer }).promise
    const pages: PDFPage[] = []

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum)
      const viewport = page.getViewport({ scale: 2.0 })

      const canvas = document.createElement("canvas")
      const context = canvas.getContext("2d")
      canvas.height = viewport.height
      canvas.width = viewport.width

      if (context) {
        await page.render({
          canvasContext: context,
          viewport: viewport,
        }).promise

        pages.push({
          canvas,
          pageNumber: pageNum,
        })
      }
    }

    return pages
  }

  // 面積計算（Shoelace formula）
  const calculatePolygonArea = (polygonPoints: Point[]) => {
    if (polygonPoints.length < 3) return 0

    let area = 0
    for (let i = 0; i < polygonPoints.length; i++) {
      const j = (i + 1) % polygonPoints.length
      area += polygonPoints[i].x * polygonPoints[j].y
      area -= polygonPoints[j].x * polygonPoints[i].y
    }
    return Math.abs(area) / 2
  }

  // 長さ計算（2点間の距離）
  const calculateDistance = (point1: Point, point2: Point) => {
    return Math.sqrt(Math.pow(point2.x - point1.x, 2) + Math.pow(point2.y - point1.y, 2))
  }

  // 複数点の線分の合計長さを計算
  const calculateTotalLength = (points: Point[]) => {
    if (points.length < 2) return 0

    let totalLength = 0
    for (let i = 0; i < points.length - 1; i++) {
      totalLength += calculateDistance(points[i], points[i + 1])
    }
    return totalLength
  }

  // 測定結果の面積を再計算して更新
  const updateMeasurementArea = (measurementId: string, newArea: number) => {
    setAllMeasurements((prev) =>
      prev.map((measurement) => {
        if (measurement.id === measurementId) {
          return {
            ...measurement,
            area: newArea,
          }
        }
        return measurement
      }),
    )
    setEditingAreaId(null)
    setEditingAreaValue("")
  }

  // 測定結果の長さを更新
  const updateMeasurementLength = (measurementId: string, newLength: number) => {
    setAllMeasurements((prev) =>
      prev.map((measurement) => {
        if (measurement.id === measurementId) {
          const newArea = measurement.height && measurement.height > 0 ? newLength * measurement.height : 0
          return {
            ...measurement,
            length: newLength,
            area: Math.round(newArea * 100) / 100,
          }
        }
        return measurement
      }),
    )
    setEditingLengthId(null)
    setEditingLengthValue("")
  }

  // 測定名を更新
  const updateMeasurementName = (measurementId: string, newName: string) => {
    setAllMeasurements((prev) =>
      prev.map((measurement) => {
        if (measurement.id === measurementId) {
          return {
            ...measurement,
            name: newName,
          }
        }
        return measurement
      }),
    )
    setEditingMeasurementId(null)
    setEditingMeasurementName("")
  }

  // 測定の色を更新
  const updateMeasurementColor = (measurementId: string, newColor: string) => {
    setAllMeasurements((prev) =>
      prev.map((measurement) => {
        if (measurement.id === measurementId) {
          return {
            ...measurement,
            color: newColor,
          }
        }
        return measurement
      }),
    )
    setColorPickerOpen(null)
  }

  // 測定の文字色を更新
  const updateMeasurementTextColor = (measurementId: string, newTextColor: string) => {
    setAllMeasurements((prev) =>
      prev.map((measurement) => {
        if (measurement.id === measurementId) {
          return {
            ...measurement,
            textColor: newTextColor,
          }
        }
        return measurement
      }),
    )
    setTextColorPickerOpen(null)
  }

  // 測定結果の除外状態を切り替え
  const toggleMeasurementExclusion = (measurementId: string) => {
    setAllMeasurements((prev) =>
      prev.map((measurement) => {
        if (measurement.id === measurementId) {
          return {
            ...measurement,
            excluded: !measurement.excluded,
          }
        }
        return measurement
      }),
    )
  }

  // 測定名の編集を開始
  const startEditingName = (measurement: AreaResult) => {
    setEditingMeasurementId(measurement.id)
    setEditingMeasurementName(measurement.name)
  }

  // 面積編集を開始
  const startEditingArea = (measurement: AreaResult) => {
    setEditingAreaId(measurement.id)
    setEditingAreaValue(measurement.area.toString())
  }

  // 長さ編集を開始
  const startEditingLength = (measurement: AreaResult) => {
    setEditingLengthId(measurement.id)
    setEditingLengthValue(measurement.length?.toString() || "0")
  }

  // 面積編集をキャンセル
  const cancelEditingArea = () => {
    setEditingAreaId(null)
    setEditingAreaValue("")
  }

  // 長さ編集をキャンセル
  const cancelEditingLength = () => {
    setEditingLengthId(null)
    setEditingLengthValue("")
  }

  // 測定名の編集をキャンセル
  const cancelEditingName = () => {
    setEditingMeasurementId(null)
    setEditingMeasurementName("")
  }

  // スケール設定の基準点を更新
  const updateScalePoints = (newPoints: Point[]) => {
    setScalePoints(newPoints)
    const currentPageScale = pageScales.find((ps) => ps.pageNumber === currentPage + 1)
    if (currentPageScale && newPoints.length === 2) {
      const pixelDistance = Math.sqrt(
        Math.pow(newPoints[1].x - newPoints[0].x, 2) + Math.pow(newPoints[1].y - newPoints[0].y, 2),
      )
      const newScaleFactor = currentPageScale.realDistance / pixelDistance

      setPageScales((prev) =>
        prev.map((ps) =>
          ps.pageNumber === currentPage + 1
            ? {
                ...ps,
                referencePoints: newPoints,
                scaleFactor: newScaleFactor,
              }
            : ps,
        ),
      )
      setScaleFactor(newScaleFactor)
    }
  }

  // ページ名を設定する関数
  const updatePageName = (pageNumber: number, newName: string) => {
    setPageNames((prev) => ({
      ...prev,
      [pageNumber]: newName,
    }))
    setEditingPageName(null)
    setEditingPageNameValue("")
  }

  // ページの測定結果を一括リネーム
  const renamePageMeasurements = (pageNumber: number, newPageName: string) => {
    setAllMeasurements((prev) =>
      prev.map((measurement) => {
        if (measurement.pageNumber === pageNumber) {
          const measurementIndex =
            prev
              .filter((m) => m.pageNumber === pageNumber && m.measurementType === measurement.measurementType)
              .findIndex((m) => m.id === measurement.id) + 1

          const newName =
            measurement.measurementType === "length"
              ? `${newPageName}-長さ測定${measurementIndex}`
              : `${newPageName}-測定${measurementIndex}`

          return {
            ...measurement,
            name: newName,
          }
        }
        return measurement
      }),
    )
  }

  // ページ名の編集を開始
  const startEditingPageName = (pageNumber: number) => {
    setEditingPageName(pageNumber)
    setEditingPageNameValue(pageNames[pageNumber] || `ページ${pageNumber}`)
  }

  // ページ名の編集をキャンセル
  const cancelEditingPageName = () => {
    setEditingPageName(null)
    setEditingPageNameValue("")
  }

  // ドラッグアンドドロップのイベントハンドラー
  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragOver(true)
  }

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragOver(false)
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragOver(false)

    const files = e.dataTransfer.files
    if (files.length > 0) {
      const file = files[0]
      if (file.type === "application/pdf") {
        const fileInput = document.getElementById("pdf-upload") as HTMLInputElement
        if (fileInput) {
          const dt = new DataTransfer()
          dt.items.add(file)
          fileInput.files = dt.files

          const event = { target: { files: [file] } } as React.ChangeEvent<HTMLInputElement>
          handleFileUpload(event)
        }
      } else {
        setError("PDFファイルのみアップロード可能です")
      }
    }
  }

  // パネルドラッグのイベントハンドラー
  const handlePanelMouseDown = (e: React.MouseEvent) => {
    setIsDraggingPanel(true)
    setDragStartPos({
      x: e.clientX - panelPosition.x,
      y: e.clientY - panelPosition.y,
    })
    e.preventDefault()
  }

  const handlePanelMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDraggingPanel) return

      const newX = e.clientX - dragStartPos.x
      const newY = e.clientY - dragStartPos.y

      const maxX = window.innerWidth - 224
      const maxY = window.innerHeight - 200

      setPanelPosition({
        x: Math.max(0, Math.min(newX, maxX)),
        y: Math.max(0, Math.min(newY, maxY)),
      })
    },
    [isDraggingPanel, dragStartPos.x, dragStartPos.y],
  )

  const handlePanelMouseUp = useCallback(() => {
    setIsDraggingPanel(false)
  }, [])

  // パネルドラッグのイベントリスナーを追加
  useEffect(() => {
    if (isDraggingPanel) {
      const handleMouseMove = (e: MouseEvent) => {
        e.preventDefault()
        handlePanelMouseMove(e)
      }

      const handleMouseUp = (e: MouseEvent) => {
        e.preventDefault()
        handlePanelMouseUp()
      }

      document.addEventListener("mousemove", handleMouseMove, { passive: false })
      document.addEventListener("mouseup", handleMouseUp, { passive: false })

      document.body.style.userSelect = "none"
      document.body.style.cursor = "grabbing"

      return () => {
        document.removeEventListener("mousemove", handleMouseMove)
        document.removeEventListener("mouseup", handleMouseUp)
        document.body.style.userSelect = ""
        document.body.style.cursor = ""
      }
    }
  }, [isDraggingPanel, handlePanelMouseMove, handlePanelMouseUp])

  // オーバーレイキャンバスに描画
  const drawOverlay = useCallback(() => {
    const overlayCanvas = overlayCanvasRef.current
    const mainCanvas = canvasRef.current
    if (!overlayCanvas || !mainCanvas) return

    const ctx = overlayCanvas.getContext("2d")
    if (!ctx) return

    overlayCanvas.width = mainCanvas.width
    overlayCanvas.height = mainCanvas.height

    ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height)

    currentPageMeasurements.forEach((measurement) => {
      if (measurement.measurementType === "length" && measurement.points.length >= 2) {
        ctx.strokeStyle = measurement.color
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(measurement.points[0].x, measurement.points[0].y)
        for (let i = 1; i < measurement.points.length; i++) {
          ctx.lineTo(measurement.points[i].x, measurement.points[i].y)
        }
        ctx.stroke()

        const textPos = measurement.textPosition || getDefaultTextPosition(measurement)
        const textColor = measurement.textColor || "#ffffff"

        ctx.fillStyle = textColor
        ctx.strokeStyle = textColor === "#ffffff" ? "#000000" : "#ffffff"
        ctx.lineWidth = 2
        ctx.font = "bold 16px Arial"
        ctx.textAlign = "center"

        if (showMeasurementNames) {
          ctx.strokeText(measurement.name, textPos.x, textPos.y)
          ctx.fillText(measurement.name, textPos.x, textPos.y)
        }

        if (showAreaValues) {
          ctx.font = "bold 14px Arial"
          const lengthText = `長さ: ${measurement.length} ${measurement.unit}`
          ctx.strokeText(lengthText, textPos.x, textPos.y + 20)
          ctx.fillText(lengthText, textPos.x, textPos.y + 20)

          if (measurement.height && measurement.height > 0) {
            const areaText = `面積: ${measurement.area} ${measurement.unit}²`
            ctx.strokeText(areaText, textPos.x, textPos.y + 40)
            ctx.fillText(areaText, textPos.x, textPos.y + 40)
          }
        }
      } else if (measurement.points.length > 2) {
        ctx.strokeStyle = measurement.color
        ctx.fillStyle = measurement.color + "40"
        ctx.lineWidth = 3

        ctx.beginPath()
        ctx.moveTo(measurement.points[0].x, measurement.points[0].y)
        for (let i = 1; i < measurement.points.length; i++) {
          ctx.lineTo(measurement.points[i].x, measurement.points[i].y)
        }
        ctx.closePath()
        ctx.fill()
        ctx.stroke()

        const textPos = measurement.textPosition || getDefaultTextPosition(measurement)
        const textColor = measurement.textColor || "#ffffff"

        ctx.fillStyle = textColor
        ctx.strokeStyle = textColor === "#ffffff" ? "#000000" : "#ffffff"
        ctx.lineWidth = 2
        ctx.font = "bold 16px Arial"
        ctx.textAlign = "center"

        if (showMeasurementNames) {
          ctx.strokeText(measurement.name, textPos.x, textPos.y)
          ctx.fillText(measurement.name, textPos.x, textPos.y)
        }

        if (showAreaValues) {
          ctx.font = "bold 14px Arial"
          const areaText = `${measurement.area} ${measurement.unit}²`
          ctx.strokeText(areaText, textPos.x, textPos.y + 25)
          ctx.fillText(areaText, textPos.x, textPos.y + 25)
        }
      }
    })

    if (scaleMode) {
      if (scalePoints.length >= 2) {
        ctx.strokeStyle = "#ef4444"
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(scalePoints[0].x, scalePoints[0].y)
        ctx.lineTo(scalePoints[1].x, scalePoints[1].y)
        ctx.stroke()
      }

      scalePoints.forEach((point, index) => {
        ctx.fillStyle = "#ef4444"
        ctx.beginPath()
        ctx.arc(point.x, point.y, 8, 0, 2 * Math.PI)
        ctx.fill()
        ctx.fillStyle = "#ffffff"
        ctx.font = "bold 14px Arial"
        ctx.textAlign = "center"
        ctx.fillText(`${index + 1}`, point.x, point.y + 5)
      })
    } else if (lengthMode) {
      if (lengthPoints.length >= 2) {
        ctx.strokeStyle = "#3b82f6"
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(lengthPoints[0].x, lengthPoints[0].y)
        for (let i = 1; i < lengthPoints.length; i++) {
          ctx.lineTo(lengthPoints[i].x, lengthPoints[i].y)
        }
        ctx.stroke()

        const midIndex = Math.floor(lengthPoints.length / 2)
        const midX = lengthPoints[midIndex].x
        const midY = lengthPoints[midIndex].y
        const totalPixelLength = calculateTotalLength(lengthPoints)
        const scaledLength = totalPixelLength * scaleFactor

        ctx.fillStyle = "#ffffff"
        ctx.strokeStyle = "#000000"
        ctx.lineWidth = 2
        ctx.font = "bold 14px Arial"
        ctx.textAlign = "center"
        const lengthText = `${Math.round(scaledLength * 100) / 100} ${unit}`
        ctx.strokeText(lengthText, midX, midY - 10)
        ctx.fillText(lengthText, midX, midY - 10)
      }

      lengthPoints.forEach((point, index) => {
        ctx.fillStyle = "#3b82f6"
        ctx.beginPath()
        ctx.arc(point.x, point.y, 8, 0, 2 * Math.PI)
        ctx.fill()
        ctx.fillStyle = "#ffffff"
        ctx.font = "bold 14px Arial"
        ctx.textAlign = "center"
        ctx.fillText(`${index + 1}`, point.x, point.y + 5)
      })
    } else {
      if (points.length > 0) {
        ctx.strokeStyle = "#10b981"
        ctx.fillStyle = "rgba(16, 185, 129, 0.3)"
        ctx.lineWidth = 3

        ctx.beginPath()
        ctx.moveTo(points[0].x, points[0].y)
        for (let i = 1; i < points.length; i++) {
          ctx.lineTo(points[i].x, points[i].y)
        }
        if (points.length > 2) {
          ctx.closePath()
          ctx.fill()
        }
        ctx.stroke()
      }

      points.forEach((point, index) => {
        ctx.fillStyle = "#10b981"
        ctx.beginPath()
        ctx.arc(point.x, point.y, 8, 0, 2 * Math.PI)
        ctx.fill()
        ctx.fillStyle = "#ffffff"
        ctx.font = "bold 14px Arial"
        ctx.textAlign = "center"
        ctx.fillText(`${index + 1}`, point.x, point.y + 5)
      })
    }
  }, [
    points,
    scalePoints,
    scaleMode,
    currentPageMeasurements,
    lengthMode,
    lengthPoints,
    showMeasurementNames,
    showAreaValues,
    scaleFactor,
    unit,
  ])

  // PDFページを表示
  const displayCurrentPage = useCallback(() => {
    if (pdfPages.length === 0 || !canvasRef.current) return

    const canvas = canvasRef.current
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const pdfCanvas = pdfPages[currentPage].canvas
    canvas.width = pdfCanvas.width
    canvas.height = pdfCanvas.height

    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(pdfCanvas, 0, 0)

    drawOverlay()
  }, [pdfPages, currentPage, drawOverlay])

  // デフォルトの文字位置を取得
  const getDefaultTextPosition = (measurement: AreaResult): Point => {
    if (measurement.measurementType === "length" && measurement.points.length >= 2) {
      const midIndex = Math.floor(measurement.points.length / 2)
      return {
        x: measurement.points[midIndex].x,
        y: measurement.points[midIndex].y - 25,
      }
    } else if (measurement.points.length > 2) {
      return {
        x: measurement.points.reduce((sum, p) => sum + p.x, 0) / measurement.points.length,
        y: measurement.points.reduce((sum, p) => sum + p.y, 0) / measurement.points.length - 10,
      }
    }
    return { x: 0, y: 0 }
  }

  // マウスダウン処理
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return

    if (isDraggingPanel) return

    const canvas = overlayCanvasRef.current
    if (!canvas) return

    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height

    const x = (e.clientX - rect.left) * scaleX
    const y = (e.clientY - rect.top) * scaleY

    for (const measurement of currentPageMeasurements) {
      const textPos = measurement.textPosition || getDefaultTextPosition(measurement)

      if (showMeasurementNames || showAreaValues) {
        const textWidth = 120
        const textHeight = measurement.measurementType === "length" ? 60 : 45
        if (
          x >= textPos.x - textWidth / 2 &&
          x <= textPos.x + textWidth / 2 &&
          y >= textPos.y - textHeight / 2 &&
          y <= textPos.y + textHeight / 2
        ) {
          setDraggingTextId(measurement.id)
          setDragOffset({ x: x - textPos.x, y: y - textPos.y })
          return
        }
      }
    }

    handleCanvasClick(e)
  }

  // マウス移動処理
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = overlayCanvasRef.current
    if (!canvas) return

    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height

    const x = (e.clientX - rect.left) * scaleX
    const y = (e.clientY - rect.top) * scaleY

    if (draggingTextId) {
      const newPosition = { x: x - dragOffset.x, y: y - dragOffset.y }

      setAllMeasurements((prev) =>
        prev.map((measurement) =>
          measurement.id === draggingTextId ? { ...measurement, textPosition: newPosition } : measurement,
        ),
      )
      return
    }

    let isOverText = false
    for (const measurement of currentPageMeasurements) {
      const textPos = measurement.textPosition || getDefaultTextPosition(measurement)
      const textWidth = 120
      const textHeight = 40

      if (
        x >= textPos.x - textWidth / 2 &&
        x <= textPos.x + textWidth / 2 &&
        y >= textPos.y - textHeight / 2 &&
        y <= textPos.y + textHeight / 2
      ) {
        isOverText = true
        break
      }
    }

    if (canvas) {
      canvas.style.cursor = isOverText ? "move" : "crosshair"
    }
  }

  // マウスアップ処理
  const handleMouseUp = () => {
    setDraggingTextId(null)
    setDragOffset({ x: 0, y: 0 })
  }

  // キャンバスクリック処理
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return

    if (colorPickerOpen) return

    const canvas = overlayCanvasRef.current
    if (!canvas) return

    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height

    const x = (e.clientX - rect.left) * scaleX
    const y = (e.clientY - rect.top) * scaleY

    if (scaleMode) {
      if (scalePoints.length < 2) {
        setScalePoints((prev) => [...prev, { x, y }])
      }
    } else if (lengthMode) {
      setLengthPoints((prev) => [...prev, { x, y }])
    } else {
      setPoints((prev) => [...prev, { x, y }])
    }
  }

  // 右クリックのコンテキストメニューを無効化
  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault()
  }

  // PDFファイル処理
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (file.type !== "application/pdf") {
      setError("PDFファイルを選択してください")
      return
    }

    setIsLoading(true)
    setError("")

    try {
      const newSessionId = `${file.name}-${file.size}`
      setCurrentSessionId(newSessionId)

      const savedSession = localStorage.getItem(`pdf-session-${newSessionId}`)
      let sessionData: PDFSessionData | null = null
      if (savedSession) {
        try {
          sessionData = JSON.parse(savedSession)
        } catch (error) {
          console.warn("セッションデータの解析に失敗しました:", error)
        }
      }

      const pages = await convertPDFToImages(file)
      setPdfPages(pages)
      setCurrentPage(0)
      setPdfFile(file)
      setLengthMode(false)
      setLengthPoints([])
      setHeightInput("")

      if (sessionData) {
        setAllMeasurements(sessionData.allMeasurements)
        setPageScales(sessionData.pageScales)
        setPageNames(sessionData.pageNames)
        setUnit(sessionData.unit)
        setPoints([])
        setScalePoints([])
        setScaleMode(false)
        alert(`「${file.name}」の以前の作業を復元しました。`)
      } else {
        setAllMeasurements([])
        setPageScales([])
        setPageNames({})
        setPoints([])
        setScalePoints([])
        setScaleMode(true)
        alert(
          `PDFが読み込まれました。まず基準線設定を行ってください。\n図面上の既知の距離の2点をクリックし、実際の距離を入力してください。`,
        )
      }

      const historyId = pdfHistory.find((item) => item.name === file.name && item.size === file.size)?.id
      const newHistoryEntry: PDFHistory = {
        id: historyId || newSessionId,
        name: file.name,
        size: file.size,
        uploadDate: historyId ? pdfHistory.find((h) => h.id === historyId)!.uploadDate : new Date(),
        lastAccessed: new Date(),
        measurementCount: sessionData?.allMeasurements.length || 0,
      }

      const updatedHistory = [newHistoryEntry, ...pdfHistory.filter((item) => item.id !== newHistoryEntry.id)].slice(
        0,
        20,
      )
      setPdfHistory(updatedHistory)
      savePdfHistory(updatedHistory)
    } catch (error) {
      console.error("PDF処理エラー:", error)
      setError("PDFファイルの処理に失敗しました")
    } finally {
      setIsLoading(false)
    }
  }

  // 測定を確定
  const confirmMeasurement = () => {
    if (points.length < 3) {
      setError("面積測定には最低3点が必要です")
      return
    }

    const area = calculatePolygonArea(points)
    const scaledArea = area * scaleFactor ** 2

    const pageColorIndex = currentPageMeasurements.length % MEASUREMENT_COLORS.length
    const pageName = pageNames[currentPage + 1] || `P${currentPage + 1}`

    const measurement: AreaResult = {
      id: Date.now().toString(),
      area: Math.round(scaledArea * 100) / 100,
      unit: unit,
      points: [...points],
      name:
        currentMeasurementName ||
        `${pageName}-測定${currentPageMeasurements.filter((m) => m.measurementType === "polygon").length + 1}`,
      color: MEASUREMENT_COLORS[pageColorIndex],
      textColor: "#ffffff",
      timestamp: new Date(),
      pageNumber: currentPage + 1,
      measurementType: "polygon",
    }

    setAllMeasurements((prev) => [...prev, measurement])
    setPoints([])
    setCurrentMeasurementName("")
    setError("")
  }

  // 長さ測定を確定
  const confirmLengthMeasurement = () => {
    if (lengthPoints.length < 2) {
      setError("長さ測定には最低2点が必要です")
      return
    }

    const totalPixelLength = calculateTotalLength(lengthPoints)
    const scaledLength = totalPixelLength * scaleFactor
    const height = heightInput ? Number.parseFloat(heightInput) : 0

    const calculatedArea = height > 0 ? scaledLength * height : 0

    const pageColorIndex = currentPageMeasurements.length % MEASUREMENT_COLORS.length
    const pageName = pageNames[currentPage + 1] || `P${currentPage + 1}`

    const measurement: AreaResult = {
      id: Date.now().toString(),
      area: Math.round(calculatedArea * 100) / 100,
      unit: unit,
      points: [...lengthPoints],
      name:
        currentMeasurementName ||
        `${pageName}-長さ測定${currentPageMeasurements.filter((m) => m.measurementType === "length").length + 1}`,
      color: MEASUREMENT_COLORS[pageColorIndex],
      textColor: "#ffffff",
      timestamp: new Date(),
      pageNumber: currentPage + 1,
      measurementType: "length",
      length: Math.round(scaledLength * 100) / 100,
      height: height > 0 ? height : undefined,
    }

    setAllMeasurements((prev) => [...prev, measurement])
    setLengthPoints([])
    setHeightInput("")
    setCurrentMeasurementName("")
    setError("")
  }

  // 測定を削除
  const deleteMeasurement = (id: string) => {
    setAllMeasurements((prev) => prev.filter((m) => m.id !== id))
  }

  // ページの全測定を削除
  const clearPageMeasurements = () => {
    setAllMeasurements((prev) => prev.filter((m) => m.pageNumber !== currentPage + 1))
  }

  // スケール設定
  const setScale = () => {
    if (scalePoints.length < 2 || !realDistance) {
      setError("2点を選択し、実際の距離を入力してください")
      return
    }

    const pixelDistance = Math.sqrt(
      Math.pow(scalePoints[1].x - scalePoints[0].x, 2) + Math.pow(scalePoints[1].y - scalePoints[0].y, 2),
    )

    const newScaleFactor = Number.parseFloat(realDistance) / pixelDistance

    const pageScale: PageScale = {
      pageNumber: currentPage + 1,
      scaleFactor: newScaleFactor,
      unit: unit,
      referencePoints: [...scalePoints],
      realDistance: Number.parseFloat(realDistance),
      timestamp: new Date(),
    }

    setPageScales((prev) => {
      const existingIndex = prev.findIndex((ps) => ps.pageNumber === currentPage + 1)
      if (existingIndex >= 0) {
        const updated = [...prev]
        updated[existingIndex] = pageScale
        return updated
      } else {
        return [...prev, pageScale]
      }
    })

    setAllMeasurements((prev) =>
      prev.map((measurement) => {
        if (measurement.pageNumber === currentPage + 1) {
          if (measurement.measurementType === "length") {
            const totalPixelLength = calculateTotalLength(measurement.points)
            const newScaledLength = totalPixelLength * newScaleFactor
            const newCalculatedArea = newScaledLength * (measurement.height || 1)

            return {
              ...measurement,
              length: Math.round(newScaledLength * 100) / 100,
              area: Math.round(newCalculatedArea * 100) / 100,
              unit: unit,
            }
          } else {
            const pixelArea = calculatePolygonArea(measurement.points)
            const newScaledArea = pixelArea * newScaleFactor ** 2

            return {
              ...measurement,
              area: Math.round(newScaledArea * 100) / 100,
              unit: unit,
            }
          }
        }
        return measurement
      }),
    )

    setScaleFactor(newScaleFactor)
    setScaleMode(false)
    setScalePoints([])
    setRealDistance("")
    setError("")

    const currentPageMeasurementsCount = allMeasurements.filter((m) => m.pageNumber === currentPage + 1).length
    const message =
      currentPageMeasurementsCount > 0
        ? `ページ ${currentPage + 1} の基準線が設定されました: 1px = ${newScaleFactor.toFixed(4)} ${unit}\n既存の測定結果 ${currentPageMeasurementsCount}件を新しい基準線で再計算しました。`
        : `ページ ${currentPage + 1} の基準線が設定されました: 1px = ${newScaleFactor.toFixed(4)} ${unit}`

    alert(message)
  }

  // ページのスケール設定をクリア
  const clearPageScale = (pageNumber: number) => {
    setPageScales((prev) => prev.filter((ps) => ps.pageNumber !== pageNumber))
    if (pageNumber === currentPage + 1) {
      setScaleFactor(1)
    }
  }

  // リセット
  const resetCurrentMeasurement = () => {
    setPoints([])
    setCurrentMeasurementName("")
    setError("")
  }

  const resetLengthMeasurement = () => {
    setLengthPoints([])
    setHeightInput("")
    setCurrentMeasurementName("")
    setError("")
  }

  const resetScale = () => {
    setScalePoints([])
    setScaleMode(false)
    setRealDistance("")
    setError("")
  }

  // 最後の点を削除
  const undoLastPoint = () => {
    setPoints((prev) => prev.slice(0, -1))
  }

  const undoLastLengthPoint = () => {
    setLengthPoints((prev) => prev.slice(0, -1))
  }

  const undoLastScalePoint = () => {
    setScalePoints((prev) => prev.slice(0, -1))
  }

  // 全測定をクリア
  const clearAllMeasurements = () => {
    setAllMeasurements([])
    setPoints([])
    setCurrentMeasurementName("")
  }

  // ページ変更
  const changePage = (newPage: number) => {
    if (newPage >= 0 && newPage < pdfPages.length) {
      setCurrentPage(newPage)
      setPoints([])
      setCurrentMeasurementName("")
      setScalePoints([])
      setScaleMode(false)
      setEditingMeasurementId(null)
      setEditingMeasurementName("")
      setEditingPageName(null)
      setEditingPageNameValue("")
      setColorPickerOpen(null)
      setLengthMode(false)
      setLengthPoints([])
      setHeightInput("")

      const pageScale = pageScales.find((ps) => ps.pageNumber === newPage + 1)
      if (pageScale) {
        setScaleFactor(pageScale.scaleFactor)
        setUnit(pageScale.unit)
      } else {
        setScaleFactor(1)
      }
    }
  }

  // 初期化時にライブラリを読み込み
  useEffect(() => {
    loadXLSX()
    loadJsPDF()
    loadPdfHistory()
    initializeVisitorStats()
  }, [loadXLSX, loadJsPDF, loadPdfHistory, initializeVisitorStats])

  // 現在のページ表示とオーバーレイ描画
  useEffect(() => {
    displayCurrentPage()
  }, [displayCurrentPage])

  useEffect(() => {
    drawOverlay()
  }, [drawOverlay])

  // 作業状態を自動保存
  useEffect(() => {
    if (!currentSessionId || isLoading) return

    const sessionData: PDFSessionData = {
      allMeasurements,
      pageScales,
      pageNames,
      unit,
    }

    try {
      localStorage.setItem(`pdf-session-${currentSessionId}`, JSON.stringify(sessionData))
    } catch (error) {
      console.error("セッションデータの保存に失敗しました:", error)
      if (error instanceof DOMException && error.name === "QuotaExceededError") {
        setError(
          "ブラウザの保存容量の上限に達しました。古いPDFの履歴を削除するか、測定データをエクスポートしてからクリアしてください。",
        )
      }
    }
  }, [allMeasurements, pageScales, pageNames, unit, currentSessionId, isLoading])

  return (
    <div className="min-h-screen bg-gray-100">
      {/* ヘッダー */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <h1 className="text-xl font-bold">ズメンセキ - PDF図面かんたん測量</h1>
          
        </div>
      </div>

      {/* 固定操作パネル */}
      {pdfPages.length > 0 && (
        <div
          className={`fixed z-50 bg-white shadow-lg rounded-lg border ${
            isPanelMinimized ? "w-12" : "w-56"
          } ${isDraggingPanel ? "cursor-grabbing transition-none" : "transition-all duration-300"}`}
          style={{
            left: `${panelPosition.x}px`,
            top: `${panelPosition.y}px`,
          }}
        >
          {isPanelMinimized ? (
            <div className="p-2">
              <button
                onClick={() => setIsPanelMinimized(false)}
                className="w-8 h-8 flex items-center justify-center bg-blue-600 text-white hover:bg-blue-700 rounded shadow-md"
                title="パネルを展開"
              >
                <span className="text-sm font-bold">▶</span>
              </button>
            </div>
          ) : (
            <div className="p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center space-x-2">
                  <div
                    className={`cursor-grab active:cursor-grabbing p-1 hover:bg-gray-100 rounded ${
                      isDraggingPanel ? "bg-gray-200" : ""
                    }`}
                    onMouseDown={handlePanelMouseDown}
                    title="パネルを移動"
                  >
                    <svg className="w-4 h-4 text-gray-500" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M3 4h14a1 1 0 010 2H3a1 1 0 010-2zm0 5h14a1 1 0 010 2H3a1 1 0 010-2zm0 5h14a1 1 0 010 2H3a1 1 0 010-2z" />
                    </svg>
                  </div>

                  <span className="font-medium text-gray-700 text-xs">操作パネル</span>
                </div>
                <button
                  onClick={() => setIsPanelMinimized(true)}
                  className="w-8 h-8 flex items-center justify-center bg-gray-200 text-gray-700 hover:bg-gray-300 rounded shadow-sm"
                  title="パネルを最小化"
                >
                  <span className="text-sm font-bold">◀</span>
                </button>
              </div>
              <div className="space-y-3 text-xs">
                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => setScaleMode(!scaleMode)}
                      className={`px-3 py-1 text-[10px] rounded ${
                        scaleMode ? "bg-blue-600 text-white" : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                      } ${lengthMode ? "opacity-50 cursor-not-allowed" : ""}`}
                      disabled={lengthMode}
                    >
                      基準線設定
                    </button>
                    {scaleMode && (
                      <select
                        value={unit}
                        onChange={(e) => setUnit(e.target.value)}
                        className="px-2 py-1 text-[10px] w-12 border rounded"
                      >
                        <option value="m">m</option>
                        <option value="cm">cm</option>
                        <option value="mm">mm</option>
                      </select>
                    )}
                  </div>

                  {scaleMode && (
                    <div className="space-y-2 p-3 bg-blue-50 rounded-lg border border-blue-200">
                      <div className="flex items-center space-x-2">
                        <input
                          type="number"
                          placeholder="実際の距離"
                          value={realDistance}
                          onChange={(e) => setRealDistance(e.target.value)}
                          className="flex-1 px-2 py-1 text-[10px] border rounded"
                        />
                      </div>
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={setScale}
                          className="flex-1 px-3 py-1 text-[10px] bg-blue-600 text-white hover:bg-blue-700 rounded"
                        >
                          設定
                        </button>
                        <button
                          onClick={undoLastScalePoint}
                          className="px-3 py-1 text-[10px] bg-gray-200 text-gray-700 hover:bg-gray-300 rounded"
                          disabled={scalePoints.length === 0}
                        >
                          戻る
                        </button>
                        <button
                          onClick={resetScale}
                          className="px-3 py-1 text-[10px] bg-gray-200 text-gray-700 hover:bg-gray-300 rounded"
                        >
                          リセット
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {!scaleMode && (
                  <div className="space-y-2 border-t pt-3">
                    <input
                      type="text"
                      placeholder="測定名"
                      value={currentMeasurementName}
                      onChange={(e) => setCurrentMeasurementName(e.target.value)}
                      className="w-full px-2 py-1 text-[10px] border rounded"
                    />

                    {!lengthMode && (
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={confirmMeasurement}
                          className="flex-1 px-3 py-1 text-[10px] bg-transparent border border-gray-300 text-gray-700 hover:bg-gray-50 rounded"
                        >
                          測定確定
                        </button>
                        <button
                          onClick={undoLastPoint}
                          className="px-3 py-1 text-[10px] bg-gray-100 text-gray-600 hover:bg-gray-200 rounded"
                          disabled={points.length === 0}
                        >
                          戻る
                        </button>
                        <button
                          onClick={resetCurrentMeasurement}
                          className="px-3 py-1 text-[10px] bg-gray-100 text-gray-600 hover:bg-gray-200 rounded"
                        >
                          リセット
                        </button>
                      </div>
                    )}

                    <button
                      onClick={() => setLengthMode(!lengthMode)}
                      className={`w-full px-3 py-1 text-[10px] rounded ${
                        lengthMode ? "bg-blue-600 text-white" : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                      }`}
                    >
                      面積測定↔長さ測定
                    </button>

                    {lengthMode && (
                      <div className="space-y-2">
                        <div className="flex items-center space-x-2">
                          <input
                            type="number"
                            placeholder="高さ"
                            value={heightInput}
                            onChange={(e) => setHeightInput(e.target.value)}
                            className="flex-1 px-2 py-1 text-[10px] border rounded"
                          />
                          <select
                            value={unit}
                            onChange={(e) => setUnit(e.target.value)}
                            className="w-20 px-2 py-1 text-[10px] border rounded"
                          >
                            <option value="m">m</option>
                            <option value="cm">cm</option>
                            <option value="mm">mm</option>
                          </select>
                        </div>
                        <div className="flex items-center space-x-2">
                          <button
                            onClick={confirmLengthMeasurement}
                            className="flex-1 px-3 py-1 text-[10px] bg-transparent border border-gray-300 text-gray-700 hover:bg-gray-50 rounded"
                          >
                            長さを確定
                          </button>
                          <button
                            onClick={undoLastLengthPoint}
                            className="px-3 py-1 text-[10px] bg-gray-100 text-gray-600 hover:bg-gray-200 rounded"
                            disabled={lengthPoints.length === 0}
                          >
                            戻る
                          </button>
                          <button
                            onClick={resetLengthMeasurement}
                            className="px-3 py-1 text-[10px] bg-gray-100 text-gray-600 hover:bg-gray-200 rounded"
                          >
                            リセット
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* PDF管理モーダル */}
      {showPdfManager && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full mx-4 max-h-[80vh] overflow-hidden">
            <div className="p-6 border-b">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold">PDF管理</h2>
                <button onClick={() => setShowPdfManager(false)} className="text-gray-500 hover:text-gray-700">
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
            <div className="p-6 overflow-y-auto max-h-[60vh]">
              {pdfHistory.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <svg
                    className="w-16 h-16 mx-auto mb-4 text-gray-300"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                  <p>PDF履歴がありません</p>
                  <p className="text-sm">PDFファイルをアップロードすると、ここに履歴が表示されます。</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {pdfHistory.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between p-4 border rounded-lg hover:bg-gray-50"
                    >
                      <div className="flex-1">
                        <div className="flex items-center space-x-3">
                          <svg className="w-8 h-8 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                            />
                          </svg>
                          <div>
                            <h3 className="font-medium text-gray-900">{item.name}</h3>
                            <div className="text-sm text-gray-500 space-y-1">
                              <div>サイズ: {formatFileSize(item.size)}</div>
                              <div>測定数: {item.measurementCount}件</div>
                              <div>アップロード: {item.uploadDate.toLocaleString("ja-JP")}</div>
                              <div>最終アクセス: {item.lastAccessed.toLocaleString("ja-JP")}</div>
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => selectPdfFromHistory(item)}
                          className="px-3 py-1 text-sm bg-blue-600 text-white hover:bg-blue-700 rounded"
                        >
                          再開
                        </button>
                        {deletingPdfId === item.id ? (
                          <div className="flex items-center space-x-2">
                            <button
                              onClick={() => deletePdfFromHistory(item.id)}
                              className="px-3 py-1 text-sm bg-red-600 text-white hover:bg-red-700 rounded"
                            >
                              確認
                            </button>
                            <button
                              onClick={() => setDeletingPdfId(null)}
                              className="px-3 py-1 text-sm bg-gray-200 text-gray-700 hover:bg-gray-300 rounded"
                            >
                              キャンセル
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setDeletingPdfId(item.id)}
                            className="px-3 py-1 text-sm text-red-600 hover:text-red-800 bg-transparent hover:bg-red-50 rounded"
                          >
                            削除
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* メインコンテンツエリア */}
      <div className={pdfPages.length > 0 ? "pt-20 p-4" : "p-4"}>
        <div className="bg-white shadow-lg rounded-lg border">
          <div className="p-6 space-y-4">
            {/* ファイル選択部分 */}
            <div className="flex items-center justify-center min-h-[200px]">
              <div
                className={`w-full max-w-md p-6 border-2 border-dashed rounded-lg transition-colors ${
                  isDragOver ? "border-blue-500 bg-blue-50" : "border-gray-300 hover:border-gray-400"
                }`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <input
                  type="file"
                  id="pdf-upload"
                  accept="application/pdf"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <div className="text-center space-y-3">
                  <div className="flex justify-center">
                    <svg className="w-12 h-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                      />
                    </svg>
                  </div>
                  <button
                    onClick={() => document.getElementById("pdf-upload")?.click()}
                    disabled={isLoading}
                    className="w-full flex items-center justify-center px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
                  >
                    <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                      />
                    </svg>
                    PDFファイルを選択
                  </button>
                  <p className="text-sm text-gray-500">または、PDFファイルをここにドラッグ&ドロップ</p>

                  {pdfFile && (
                    <div className="mt-3 p-2 bg-gray-50 rounded-lg">
                      <p className="text-sm text-gray-700">
                        <span className="font-medium">ファイル:</span> {pdfFile.name}
                      </p>
                    </div>
                  )}

                  {isLoading && (
                    <div className="mt-3 flex items-center justify-center space-x-2">
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
                      <span className="text-sm text-gray-600">PDFを処理中...</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {error && <div className="p-4 bg-red-50 border border-red-200 rounded text-red-700">{error}</div>}

            {pdfPages.length > 0 && (
              <>
                <div className="relative">
                  <canvas ref={canvasRef} className="block"></canvas>
                  <canvas
                    ref={overlayCanvasRef}
                    className="absolute left-0 top-0 cursor-crosshair"
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                    onContextMenu={handleContextMenu}
                  ></canvas>
                </div>

                <div className="flex items-center justify-center space-x-4">
                  <button
                    onClick={() => changePage(currentPage - 1)}
                    disabled={currentPage === 0}
                    className="flex items-center px-4 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 disabled:opacity-50"
                  >
                    <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                    前へ
                  </button>
                  <div className="text-sm text-gray-500">
                    ページ {currentPage + 1} / {pdfPages.length}
                  </div>
                  <button
                    onClick={() => changePage(currentPage + 1)}
                    disabled={currentPage === pdfPages.length - 1}
                    className="flex items-center px-4 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 disabled:opacity-50"
                  >
                    次へ
                    <svg className="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                </div>

                <div className="flex items-center space-x-4 p-3 bg-gray-50 rounded-lg">
                  <span className="font-medium">表示設定:</span>
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showMeasurementNames}
                      onChange={(e) => setShowMeasurementNames(e.target.checked)}
                      className="w-4 h-4"
                    />
                    <span>測定名を表示</span>
                  </label>
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showAreaValues}
                      onChange={(e) => setShowAreaValues(e.target.checked)}
                      className="w-4 h-4"
                    />
                    <span>面積を表示</span>
                  </label>
                </div>

                {currentPageMeasurements.length > 0 && (
                  <div className="bg-white shadow-lg rounded-lg border">
                    <div className="p-4 border-b">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          {editingPageName === currentPage + 1 ? (
                            <div className="flex items-center space-x-2">
                              <input
                                type="text"
                                value={editingPageNameValue}
                                onChange={(e) => setEditingPageNameValue(e.target.value)}
                                className="w-40 px-2 py-1 border rounded"
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    updatePageName(currentPage + 1, editingPageNameValue)
                                    renamePageMeasurements(currentPage + 1, editingPageNameValue)
                                  } else if (e.key === "Escape") {
                                    cancelEditingPageName()
                                  }
                                }}
                              />
                              <button
                                onClick={() => {
                                  updatePageName(currentPage + 1, editingPageNameValue)
                                  renamePageMeasurements(currentPage + 1, editingPageNameValue)
                                }}
                                className="px-3 py-1 text-sm bg-gray-200 text-gray-700 hover:bg-gray-300 rounded"
                              >
                                保存
                              </button>
                              <button
                                onClick={cancelEditingPageName}
                                className="px-3 py-1 text-sm bg-gray-100 text-gray-600 hover:bg-gray-200 rounded"
                              >
                                キャンセル
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center space-x-2">
                              <span className="text-lg font-bold">
                                {pageNames[currentPage + 1] || `ページ ${currentPage + 1}`} の測定結果 (
                                {currentPageMeasurements.length}件)
                              </span>
                              <button
                                onClick={() => startEditingPageName(currentPage + 1)}
                                className="px-3 py-1 text-sm text-blue-600 hover:text-blue-800 bg-transparent hover:bg-blue-50 rounded"
                              >
                                ページ名変更
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="p-4">
                      <div className="space-y-2 max-h-96 overflow-y-auto">
                        {currentPageMeasurements.map((measurement) => (
                          <div
                            key={measurement.id}
                            className={`flex items-center justify-between p-3 border rounded-lg ${
                              measurement.excluded ? "bg-gray-100 opacity-60" : "bg-gray-50"
                            }`}
                          >
                            <div className="flex items-center space-x-3">
                              <div className="relative">
                                <div
                                  className="w-6 h-6 rounded cursor-pointer border-2 border-gray-300 hover:border-gray-400"
                                  style={{ backgroundColor: measurement.color }}
                                  onClick={() =>
                                    setColorPickerOpen(colorPickerOpen === measurement.id ? null : measurement.id)
                                  }
                                ></div>
                                {colorPickerOpen === measurement.id && (
                                  <div className="absolute top-8 left-0 z-10 bg-white border rounded-lg shadow-lg p-3">
                                    <div className="grid grid-cols-4 gap-2 mb-3">
                                      {COLOR_PALETTE.map((color) => (
                                        <div
                                          key={color}
                                          className="w-8 h-8 rounded cursor-pointer border-2 border-gray-300 hover:border-gray-400"
                                          style={{ backgroundColor: color }}
                                          onClick={() => updateMeasurementColor(measurement.id, color)}
                                        ></div>
                                      ))}
                                    </div>
                                    <div className="flex items-center space-x-2">
                                      <input
                                        type="color"
                                        value={customColor}
                                        onChange={(e) => setCustomColor(e.target.value)}
                                        className="w-16 h-8"
                                      />
                                      <button
                                        onClick={() => updateMeasurementColor(measurement.id, customColor)}
                                        className="px-3 py-1 text-sm bg-gray-200 text-gray-700 hover:bg-gray-300 rounded"
                                      >
                                        適用
                                      </button>
                                    </div>
                                    <button
                                      onClick={() => setColorPickerOpen(null)}
                                      className="mt-2 w-full px-3 py-1 text-sm bg-gray-100 text-gray-600 hover:bg-gray-200 rounded"
                                    >
                                      閉じる
                                    </button>
                                  </div>
                                )}
                              </div>

                              <div className="relative">
                                <div
                                  className="w-6 h-6 rounded cursor-pointer border-2 border-gray-300 hover:border-gray-400 flex items-center justify-center text-xs font-bold"
                                  style={{
                                    backgroundColor: measurement.textColor || "#ffffff",
                                    color: measurement.textColor === "#ffffff" ? "#000000" : "#ffffff",
                                  }}
                                  onClick={() =>
                                    setTextColorPickerOpen(
                                      textColorPickerOpen === measurement.id ? null : measurement.id,
                                    )
                                  }
                                >
                                  A
                                </div>
                                {textColorPickerOpen === measurement.id && (
                                  <div className="absolute top-8 left-0 z-10 bg-white border rounded-lg shadow-lg p-3">
                                    <div className="space-y-2">
                                      {TEXT_COLOR_OPTIONS.map((colorOption) => (
                                        <div
                                          key={colorOption.value}
                                          className="flex items-center space-x-2 cursor-pointer hover:bg-gray-100 p-2 rounded"
                                          onClick={() => updateMeasurementTextColor(measurement.id, colorOption.value)}
                                        >
                                          <div
                                            className="w-6 h-6 rounded border-2 border-gray-300 flex items-center justify-center text-xs font-bold"
                                            style={{
                                              backgroundColor: colorOption.value,
                                              color: colorOption.value === "#ffffff" ? "#000000" : "#ffffff",
                                            }}
                                          >
                                            A
                                          </div>
                                          <span>{colorOption.label}</span>
                                        </div>
                                      ))}
                                    </div>
                                    <button
                                      onClick={() => setTextColorPickerOpen(null)}
                                      className="mt-2 w-full px-3 py-1 text-sm bg-gray-100 text-gray-600 hover:bg-gray-200 rounded"
                                    >
                                      閉じる
                                    </button>
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center">
                                <label className="flex items-center space-x-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={measurement.excluded || false}
                                    onChange={() => toggleMeasurementExclusion(measurement.id)}
                                    className="w-4 h-4"
                                  />
                                  <span className="text-xs text-gray-600">除外</span>
                                </label>
                              </div>

                              <div className="flex-1">
                                {editingMeasurementId === measurement.id ? (
                                  <div className="flex items-center space-x-2">
                                    <input
                                      type="text"
                                      value={editingMeasurementName}
                                      onChange={(e) => setEditingMeasurementName(e.target.value)}
                                      className="w-64 px-2 py-1 border rounded"
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                          updateMeasurementName(measurement.id, editingMeasurementName)
                                        } else if (e.key === "Escape") {
                                          cancelEditingName()
                                        }
                                      }}
                                    />
                                    <button
                                      onClick={() => updateMeasurementName(measurement.id, editingMeasurementName)}
                                      className="px-3 py-1 text-sm bg-gray-200 text-gray-700 hover:bg-gray-300 rounded"
                                    >
                                      保存
                                    </button>
                                    <button
                                      onClick={cancelEditingName}
                                      className="px-3 py-1 text-sm bg-gray-100 text-gray-600 hover:bg-gray-200 rounded"
                                    >
                                      キャンセル
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex items-center space-x-2">
                                    <div
                                      className="font-medium cursor-pointer"
                                      onClick={() => startEditingName(measurement)}
                                    >
                                      {measurement.name}
                                    </div>
                                    <button
                                      onClick={() => startEditingName(measurement)}
                                      className="px-3 py-1 text-sm text-blue-600 hover:text-blue-800 bg-transparent hover:bg-blue-50 rounded"
                                    >
                                      測定名変更
                                    </button>
                                  </div>
                                )}

                                <div className="text-sm text-gray-600">
                                  {measurement.measurementType === "length" ? (
                                    <>
                                      長さ:{" "}
                                      {editingLengthId === measurement.id ? (
                                        <div className="inline-flex items-center space-x-1 ml-1">
                                          <input
                                            type="number"
                                            value={editingLengthValue}
                                            onChange={(e) => setEditingLengthValue(e.target.value)}
                                            className="w-20 h-6 text-xs px-1 border rounded"
                                            onKeyDown={(e) => {
                                              if (e.key === "Enter") {
                                                updateMeasurementLength(
                                                  measurement.id,
                                                  Number.parseFloat(editingLengthValue),
                                                )
                                              } else if (e.key === "Escape") {
                                                cancelEditingLength()
                                              }
                                            }}
                                          />
                                          <button
                                            onClick={() =>
                                              updateMeasurementLength(
                                                measurement.id,
                                                Number.parseFloat(editingLengthValue),
                                              )
                                            }
                                            className="h-6 px-2 text-xs bg-gray-200 text-gray-700 hover:bg-gray-300 rounded"
                                          >
                                            保存
                                          </button>
                                          <button
                                            onClick={cancelEditingLength}
                                            className="h-6 px-2 text-xs bg-gray-100 text-gray-600 hover:bg-gray-200 rounded"
                                          >
                                            キャンセル
                                          </button>
                                        </div>
                                      ) : (
                                        <span
                                          className="cursor-pointer hover:bg-gray-200 px-1 rounded"
                                          onClick={() => startEditingLength(measurement)}
                                        >
                                          {measurement.length} {measurement.unit}
                                        </span>
                                      )}
                                      {measurement.height && measurement.height > 0 && (
                                        <>
                                          {" × 高さ: "}
                                          {measurement.height} {measurement.unit}
                                          {" = 面積: "}
                                          {editingAreaId === measurement.id ? (
                                            <div className="inline-flex items-center space-x-1 ml-1">
                                              <input
                                                type="number"
                                                value={editingAreaValue}
                                                onChange={(e) => setEditingAreaValue(e.target.value)}
                                                className="w-20 h-6 text-xs px-1 border rounded"
                                                onKeyDown={(e) => {
                                                  if (e.key === "Enter") {
                                                    updateMeasurementArea(
                                                      measurement.id,
                                                      Number.parseFloat(editingAreaValue),
                                                    )
                                                  } else if (e.key === "Escape") {
                                                    cancelEditingArea()
                                                  }
                                                }}
                                              />
                                              <button
                                                onClick={() =>
                                                  updateMeasurementArea(
                                                    measurement.id,
                                                    Number.parseFloat(editingAreaValue),
                                                  )
                                                }
                                                className="h-6 px-2 text-xs bg-gray-200 text-gray-700 hover:bg-gray-300 rounded"
                                              >
                                                保存
                                              </button>
                                              <button
                                                onClick={cancelEditingArea}
                                                className="h-6 px-2 text-xs bg-gray-100 text-gray-600 hover:bg-gray-200 rounded"
                                              >
                                                キャンセル
                                              </button>
                                            </div>
                                          ) : (
                                            <span
                                              className="cursor-pointer hover:bg-gray-200 px-1 rounded"
                                              onClick={() => startEditingArea(measurement)}
                                            >
                                              {measurement.area} {measurement.unit}²
                                            </span>
                                          )}
                                        </>
                                      )}
                                    </>
                                  ) : (
                                    <>
                                      面積:{" "}
                                      {editingAreaId === measurement.id ? (
                                        <div className="inline-flex items-center space-x-1 ml-1">
                                          <input
                                            type="number"
                                            value={editingAreaValue}
                                            onChange={(e) => setEditingAreaValue(e.target.value)}
                                            className="w-20 h-6 text-xs px-1 border rounded"
                                            onKeyDown={(e) => {
                                              if (e.key === "Enter") {
                                                updateMeasurementArea(
                                                  measurement.id,
                                                  Number.parseFloat(editingAreaValue),
                                                )
                                              } else if (e.key === "Escape") {
                                                cancelEditingArea()
                                              }
                                            }}
                                          />
                                          <button
                                            onClick={() =>
                                              updateMeasurementArea(measurement.id, Number.parseFloat(editingAreaValue))
                                            }
                                            className="h-6 px-2 text-xs bg-gray-200 text-gray-700 hover:bg-gray-300 rounded"
                                          >
                                            保存
                                          </button>
                                          <button
                                            onClick={cancelEditingArea}
                                            className="h-6 px-2 text-xs bg-gray-100 text-gray-600 hover:bg-gray-200 rounded"
                                          >
                                            キャンセル
                                          </button>
                                        </div>
                                      ) : (
                                        <span
                                          className="cursor-pointer hover:bg-gray-200 px-1 rounded"
                                          onClick={() => startEditingArea(measurement)}
                                        >
                                          {measurement.area} {measurement.unit}²
                                        </span>
                                      )}
                                    </>
                                  )}
                                </div>
                                <div className="text-xs text-gray-500">
                                  {measurement.timestamp.toLocaleString("ja-JP")}
                                </div>
                              </div>
                            </div>
                            <button
                              onClick={() => deleteMeasurement(measurement.id)}
                              className="px-3 py-1 text-sm text-red-600 hover:text-red-800 bg-transparent hover:bg-red-50 rounded"
                            >
                              削除
                            </button>
                          </div>
                        ))}
                      </div>

                      <div className="mt-4 pt-4 border-t">
                        <div className="flex justify-between items-center">
                          <span className="font-medium">ページ合計:</span>
                          <span className="text-lg font-bold">
                            {Math.round(
                              currentPageMeasurements.filter((m) => !m.excluded).reduce((sum, m) => sum + m.area, 0) *
                                100,
                            ) / 100}{" "}
                            {unit}²
                          </span>
                        </div>
                        {currentPageMeasurements.some((m) => m.excluded) && (
                          <div className="flex justify-between items-center text-sm text-gray-500 mt-1">
                            <span>除外分:</span>
                            <span>
                              -
                              {Math.round(
                                currentPageMeasurements.filter((m) => m.excluded).reduce((sum, m) => sum + m.area, 0) *
                                  100,
                              ) / 100}{" "}
                              {unit}²
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="mt-4 space-y-3">
                        <div className="flex space-x-2">
                          <button
                            onClick={clearPageMeasurements}
                            className="px-4 py-2 text-sm bg-gray-200 text-gray-700 hover:bg-gray-300 rounded"
                          >
                            ページの測定をクリア
                          </button>
                          <button
                            onClick={clearAllMeasurements}
                            className="px-4 py-2 text-sm bg-gray-200 text-gray-700 hover:bg-gray-300 rounded"
                          >
                            全測定をクリア
                          </button>
                        </div>

                        <div className="border-t pt-3">
                          <div className="flex items-center space-x-2">
                            <span className="font-medium text-sm">ダウンロード:</span>
                            <button
                              onClick={downloadPDF}
                              className="px-3 py-1 text-sm bg-blue-600 text-white hover:bg-blue-700 rounded disabled:opacity-50"
                              disabled={pdfPages.length === 0 || isExporting}
                            >
                              {isExporting ? "生成中..." : "図面PDF"}
                            </button>
                            <button
                              onClick={downloadExcel}
                              className="px-3 py-1 text-sm bg-green-600 text-white hover:bg-green-700 rounded disabled:opacity-50"
                              disabled={allMeasurements.length === 0 || isExporting}
                            >
                              {isExporting ? "生成中..." : "Excel"}
                            </button>
                            <button
                              onClick={downloadCSV}
                              className="px-3 py-1 text-sm bg-gray-600 text-white hover:bg-gray-700 rounded disabled:opacity-50"
                              disabled={allMeasurements.length === 0}
                            >
                              CSV
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
