import { About } from './components/About'
import { AskQuestion } from './components/AskQuestion'
import { EarlyAccess } from './components/EarlyAccess'
import { Faqs } from './components/Faqs'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { Hero } from './components/Hero'

export default function App() {
  return (
    <>
      <Header />
      <main>
        <Hero />
        <About />
        <EarlyAccess />
        <Faqs />
        <AskQuestion />
      </main>
      <Footer />
    </>
  )
}
