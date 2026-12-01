const Footer = () => {
  return (
    <footer className="footer">
      <div className="footer-content">
        <p>© {new Date().getFullYear()} CarbonCoin Marketplace</p>
        <div className="footer-links">
          <a href="#" className="footer-link">Privacy</a>
          <span className="link-separator">|</span>
          <a href="#" className="footer-link">Terms</a>
        </div>
      </div>
    </footer>
  );
};

export default Footer;