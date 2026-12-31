import { Geist, Geist_Mono } from "next/font/google";
import { CallProvider } from "../components/calls/CallProvider";
import { rootMetadata } from "../constants/metadata";
import { AuthProvider } from "../contexts/AuthContext";
import { ToastProvider } from "../contexts/ToastContext";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = rootMetadata;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ToastProvider>
          <AuthProvider>
            <CallProvider>{children}</CallProvider>
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
