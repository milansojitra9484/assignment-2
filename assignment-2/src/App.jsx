import './App.css'
import { addMinutes, differenceInCalendarDays, format, parse, parseISO, isValid } from 'date-fns'
import { isValidYMD } from './utils/dates'

function App() {
const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
  return (
    <div>
      
    </div>
  )
}

export default App
