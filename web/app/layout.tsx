import '@fontsource-variable/geist'
import './globals.css'
import { connection } from 'next/server'
export const metadata = {
  title: 'DropRoom — Instant text & code sharing',
  description:
    'Create a private, temporary room and share text, code and clipboard content across devices.',
}
export default async function Layout({ children }: { children: React.ReactNode }) {
  await connection()
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
