import { useMemo, useState } from 'react';
import './Explore.css';
import './PageCommon.css';

const demoImages = [
  '/gallery/explore-1.jpg',
  '/gallery/explore-2.jpg',
  '/gallery/explore-3.jpg',
  '/gallery/explore-4.jpg',
  '/gallery/explore-5.jpg',
  '/gallery/explore-6.jpg',
];

 function Explore() {
  const images = demoImages;
  const [lightbox, setLightbox] = useState(null);


  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">Explore</h1>
          <p className="page-subtitle">Felling uninspired? Browse through some comics made by other users to get some ideas! </p>
        </div>
      </header>

      <div className="page-card">
        <div className="grid cols-3">
          {images.map((src, i) => (
            <button
              className="thumb"
              key={i}
              onClick={() => setLightbox(src)}
              aria-label={`Open image ${i + 1}`}
            >
              <img src={src} alt="" draggable={false} />
            </button>
          ))}
        </div>
      </div>

      {lightbox && (
        <div
          className="lb-backdrop"
          onClick={() => setLightbox(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="lb-box" onClick={(e) => e.stopPropagation()}>
            <img src={lightbox} alt="" />
          </div>
        </div>
      )}
    </div>
  );
}


export default Explore;
