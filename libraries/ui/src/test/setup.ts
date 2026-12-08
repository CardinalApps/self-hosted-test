import { configure } from '@testing-library/react'

// Every render runs under StrictMode, as the apps do, so an effect that is not safe to run twice fails here
configure({ reactStrictMode: true })
