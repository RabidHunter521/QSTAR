import "./globals.css";

export const metadata = {
  title: "Sistem Q-STAR UPM",
  description: "Sistem penarafan bintang pengurusan pentadbiran UPM",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ms">
      <body>{children}</body>
    </html>
  );
}
