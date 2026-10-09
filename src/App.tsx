import { About } from './components/About'
import { EarlyAccess } from './components/EarlyAccess'
import { Faqs } from './components/Faqs'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { Hero } from './components/Hero'
import { HowItWorks } from './components/HowItWorks'

export default function App() {
  return (
    <>
      <Header />
      <main>
        <Hero />
        <About />
        <EarlyAccess />
        <HowItWorks />
        <Faqs />
      </main>
      <Footer />
    </>
  )
}
