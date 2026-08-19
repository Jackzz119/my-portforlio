import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

const REACTIONS = ["!", "…?", "beep", "*spins*", "nope", "still nothing", "ok, go home →"];

export default function NotFound() {
  const [pokes, setPokes] = useState(0);

  useEffect(() => {
    document.title = "Module not found — Cheng Zheng";
  }, []);

  return (
    <main className="notfound">
      <div>
        <button
          className="notfound-sprite"
          onClick={() => setPokes((n) => n + 1)}
          aria-label="Poke the lost sprite"
          style={{ transform: `rotate(${(pokes % 8) * 6 - 18}deg)` }}
        >
          <img src="/assets/sprite.png" alt="" width={96} height={96} />
        </button>
        <h1>
          No module on <em>this</em> shelf.
        </h1>
        <p>
          The sprite checked twice: this slot on the workbench is empty.
          {pokes > 0 && ` (${REACTIONS[Math.min(pokes - 1, REACTIONS.length - 1)]})`}
        </p>
        <Link className="btn btn-primary" to="/">
          Back to the bench
        </Link>
      </div>
    </main>
  );
}
