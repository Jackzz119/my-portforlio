import { useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { Nav } from "./components/Nav";
import { Footer } from "./components/Footer";
import { Companion } from "./components/Companion";
import Home from "./pages/Home";
import ProjectDetail from "./pages/ProjectDetail";
import Lab from "./pages/Lab";
import NotFound from "./pages/NotFound";

/** Scroll restoration + hash deep-links (/#work from any route). */
function ScrollManager() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const el = document.querySelector(hash);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  useEffect(() => {
    if (pathname === "/") document.title = "Cheng Zheng — Playable Systems Workshop";
    if (pathname === "/lab") document.title = "Lab — Cheng Zheng";
  }, [pathname]);

  return null;
}

export default function App() {
  return (
    <>
      <ScrollManager />
      <Nav />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/work/:slug" element={<ProjectDetail />} />
        <Route path="/lab" element={<Lab />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Footer />
      <Companion />
    </>
  );
}
