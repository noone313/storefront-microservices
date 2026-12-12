import { Nav } from "./components/Nav";
import { Hero } from "./components/Hero";
import { Intro } from "./components/Intro";
import { Architecture } from "./components/Architecture";
import { Microservices } from "./components/Microservices";
import { Technologies } from "./components/Technologies";
import { Challenges } from "./components/Challenges";
import { Observability } from "./components/Observability";
import { Performance } from "./components/Performance";
import { Future } from "./components/Future";
import { Footer } from "./components/Footer";

export default function App() {
  return (
    <>
      <Nav />
      <main>
        <Hero />
        <Intro />
        <Architecture />
        <Microservices />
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
