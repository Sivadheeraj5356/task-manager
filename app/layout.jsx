import "./globals.css"

export const metadata = {
  title: "Task Manager",
  description: "Organize tasks in a personal browser workspace.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
