import { Link } from "react-router-dom";
import "./PageCommon.css";
import "./HowItWorks.css";

function HowItWorks() {
  const steps = [
    {
      key: "layout",
      icon: "🧩",
      title: "Choose a Layout",
      desc:
        "Select from ready-made comic panel grids — 4, 6, or 9 panels — and start shaping your story layout instantly.",
    },
    {
      key: "characters",
      icon: "🧑‍🎨",
      title: "Add Elements",
      desc:
        "Pick backgrounds, characters & speech bubbles from the built-in library to give life to your panels.",
    },
    {
      key: "speech",
      icon: "💬",
      title: "Add Text",
      desc:
      "Choose the Text element and figure out what your characters have to say. "
    },
    {
      key: "style",
      icon: "🎨",
      title: "Customize the Style",
      desc:
        "When choosing an element, you can modify it with the toolbar on the top left corner in the editor canvas.",
    },
    {
      key: "export",
      icon: "📤",
      title: "Export Your Comic",
      desc:
        "Download your comic in high-quality JPG or PDF format, ready to print or share online.",
    },
    {
      key: "share",
      icon: "🌍",
      title: "Share & Inspire",
      desc:
        "Share your finished comic with others and inspire creativity in the community.",
    },
  ];

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">How It Works</h1>
          <p className="page-subtitle">
            Learn how to create your own comic — step by step with <strong>Comic It!</strong>
          </p>
        </div>
        <div className="howitworks-cta">
          <Link to="/create" className="btn btn-red">Start Creating</Link>
          <Link to="/explore" className="btn btn-yellow">Explore Comics</Link>
        </div>
      </header>

      <section className="howitworks-wrap">
        <div className="howitworks-grid">
          {steps.map((s, i) => (
            <article key={s.key} className="howitworks-card">
              <div className="howitworks-icon" aria-hidden="true">
                <span>{s.icon}</span>
              </div>
              <h3 className="howitworks-title">
                Step {i + 1}: {s.title}
              </h3>
              <p className="howitworks-desc">{s.desc}</p>
            </article>
          ))}
        </div>

        <div className="howitworks-footer-note">
          Create. Customize. Share. — It’s that simple with Comic It!
        </div>
      </section>
    </div>
  );
}


export default HowItWorks;