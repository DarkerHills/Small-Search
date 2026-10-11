import { AskAnything } from './components/AskAnything'
import { EarlyAccess } from './components/EarlyAccess'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { Hero } from './components/Hero'
import { Highlights } from './components/Highlights'
import { HowItWorks } from './components/HowItWorks'

export default function App() {
  return (
    <>
      <Header />
      <main>
        <Hero />
        <HowItWorks />
        <Highlights />
        <EarlyAccess />
        <AskAnything />
      </main>
      <Footer />
    </>
  )
}
