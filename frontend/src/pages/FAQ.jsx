import './FAQ.css';
import './PageCommon.css';

function FAQ() {
  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">FAQ</h1>
        <p className="page-subtitle">
          Common questions about using <strong>Comic It!</strong>
        </p>
      </header>

      <div className="page-card faq">
        <details>
          <summary>How do I start?</summary>
          <p>
            First, create a free account and verify your email. After logging in, choose an avatar
            and click <strong>Create</strong> on the sidebar to open the comic editor.
          </p>
        </details>

        <details>
          <summary>Do I need any design skills?</summary>
          <p>
            Not at all! The editor includes pre-made panel layouts, avatars, and speech bubbles,
            so anyone can create a comic even without prior design experience.
          </p>
        </details>

        <details>
          <summary>Can I save or export my comic?</summary>
          <p>
            Yes. You can export your comic as a <strong>JPG</strong> or <strong>PDF</strong> file
            ready for printing or sharing online. Future versions will add cloud saving too.
          </p>
        </details>

        <details>
          <summary>Is my data safe?</summary>
          <p>
            Yes — passwords are hashed, and the app stores only essential data like your email,
            username, and chosen avatar. No tracking or analytics are included in this prototype.
          </p>
        </details>

        <details>
          <summary>What browsers are supported?</summary>
          <p>
            Comic It! runs best on the latest versions of Chrome, Edge, and Firefox.  
            It also works on Safari, though export performance may vary slightly.
          </p>
        </details>

        <details>
          <summary>Can I reset my password?</summary>
          <p>
            Yes. Click <strong>“Forgot my password”</strong> on the login page, enter your email,
            and follow the link sent to your inbox to create a new one.
          </p>
        </details>

        <details>
          <summary>Is Comic It! a commercial product?</summary>
          <p>
            No — this version was built as part of a university thesis project to demonstrate
            web-based comic creation and user-friendly design principles.
          </p>
        </details>
      </div>
    </div>
  );
}

export default FAQ;
