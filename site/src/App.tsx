import { Nav } from "./components/Nav";
import { Hero } from "./components/Hero";
import { Architecture } from "./components/Architecture";
import { Technologies } from "./components/Technologies";
import { Challenges } from "./components/Challenges";
import { Observability } from "./components/Observability";
import { Performance } from "./components/Performance";
import { Future } from "./components/Future";
import { Footer } from "./components/Footer";

export default function App() {
  return (
    <>
      <div className="bg-decor" aria-hidden="true" />
      <Nav />
      <main>
        <Hero />
        <Architecture />
        <Technologies />
        <Challenges />
        <Observability />
        <Performance />
        <Future />
      </main>
      <Footer />
    </>
  );
}
