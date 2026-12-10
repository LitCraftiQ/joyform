export default function Hero({ title, sub, children }) {
  return (<div className="hero"><div className="in"><div className="lg">JoyForm</div><h1>{title}</h1><p>{sub}</p>{children}</div></div>);
}
