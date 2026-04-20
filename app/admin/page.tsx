"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"

export default function AdminPage() {
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [stats, setStats] = useState({
    totalUsers: 0,
    lastLogin: "",
    passwordLastChanged: "",
  })
  const router = useRouter()

  useEffect(() => {
    loadStats()
  }, [])

  const loadStats = () => {
    try {
      const visitorStats = localStorage.getItem("visitor-stats")
      const lastLogin = localStorage.getItem("pdf-app-login-time")
      const passwordChanged = localStorage.getItem("pdf-app-password-changed")

      let totalUsers = 0
      if (visitorStats) {
        const parsed = JSON.parse(visitorStats)
        totalUsers = parsed.uniqueVisitors || 0
      }

      setStats({
        totalUsers,
        lastLogin: lastLogin ? new Date(lastLogin).toLocaleString("ja-JP") : "なし",
        passwordLastChanged: passwordChanged ? new Date(passwordChanged).toLocaleString("ja-JP") : "未設定",
      })
    } catch (error) {
      console.error("統計情報の読み込みに失敗しました:", error)
    }
  }

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError("")
    setSuccess("")

    try {
      const savedPassword = localStorage.getItem("pdf-app-password") || "zumenseki"

      if (currentPassword !== savedPassword) {
        setError("現在の合言葉が正しくありません")
        return
      }

      if (newPassword.length < 4) {
        setError("新しい合言葉は4文字以上で入力してください")
        return
      }

      if (newPassword !== confirmPassword) {
        setError("新しい合言葉と確認用合言葉が一致しません")
        return
      }

      localStorage.setItem("pdf-app-password", newPassword)
      localStorage.setItem("pdf-app-password-changed", new Date().toISOString())

      setSuccess("合言葉を正常に変更しました")
      setCurrentPassword("")
      setNewPassword("")
      setConfirmPassword("")

      loadStats()
    } catch (error) {
      setError("合言葉の変更に失敗しました")
    } finally {
      setIsLoading(false)
    }
  }

  const handleClearData = () => {
    if (confirm("本当にすべてのデータを削除しますか?この操作は取り消せません。")) {
      try {
        const keysToRemove = ["visitor-stats", "pdf-history", "last-visit-date", "current-session"]

        keysToRemove.forEach((key) => {
          localStorage.removeItem(key)
        })

        Object.keys(localStorage).forEach((key) => {
          if (key.startsWith("pdf-session-")) {
            localStorage.removeItem(key)
          }
        })

        setSuccess("すべてのデータを削除しました")
        loadStats()
      } catch (error) {
        setError("データの削除に失敗しました")
      }
    }
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <div className="bg-white shadow">
        <div className="max-w-4xl mx-auto px-4 py-6">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold text-gray-900">管理ページ</h1>
            <button
              onClick={() => router.push("/")}
              className="px-4 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
            >
              メインページへ
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">システム統計</h2>
            <div className="space-y-4">
              <div className="flex justify-between items-center p-3 bg-gray-50 rounded">
                <span className="font-medium text-gray-700">総訪問者数</span>
                <span className="text-lg font-bold text-blue-600">{stats.totalUsers.toLocaleString()}</span>
              </div>
              <div className="flex justify-between items-center p-3 bg-gray-50 rounded">
                <span className="font-medium text-gray-700">最終ログイン</span>
                <span className="text-sm text-gray-600">{stats.lastLogin}</span>
              </div>
              <div className="flex justify-between items-center p-3 bg-gray-50 rounded">
                <span className="font-medium text-gray-700">合言葉最終変更</span>
                <span className="text-sm text-gray-600">{stats.passwordLastChanged}</span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">合言葉変更</h2>
            <form onSubmit={handlePasswordChange} className="space-y-4">
              <div>
                <label htmlFor="currentPassword" className="block text-sm font-medium text-gray-700 mb-1">
                  現在の合言葉
                </label>
                <input
                  type="password"
                  id="currentPassword"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              <div>
                <label htmlFor="newPassword" className="block text-sm font-medium text-gray-700 mb-1">
                  新しい合言葉
                </label>
                <input
                  type="password"
                  id="newPassword"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              <div>
                <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 mb-1">
                  新しい合言葉(確認)
                </label>
                <input
                  type="password"
                  id="confirmPassword"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-md text-red-700 text-sm">{error}</div>
              )}

              {success && (
                <div className="p-3 bg-green-50 border border-green-200 rounded-md text-green-700 text-sm">
                  {success}
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
              >
                {isLoading ? "変更中..." : "合言葉を変更"}
              </button>
            </form>
          </div>

          <div className="bg-white rounded-lg shadow p-6 lg:col-span-2">
            <h2 className="text-xl font-bold text-gray-900 mb-4">データ管理</h2>
            <div className="space-y-4">
              <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-md">
                <h3 className="font-medium text-yellow-800 mb-2">データ削除</h3>
                <p className="text-sm text-yellow-700 mb-3">
                  訪問者統計、PDF履歴、セッションデータなどをすべて削除します。 この操作は取り消せません。
                </p>
                <button
                  onClick={handleClearData}
                  className="px-4 py-2 text-sm bg-red-600 text-white rounded hover:bg-red-700"
                >
                  すべてのデータを削除
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
