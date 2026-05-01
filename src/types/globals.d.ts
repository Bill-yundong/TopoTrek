import 'solid-js'

declare module 'solid-js' {
  namespace JSX {
    interface CSSProperties {
      [key: `--${string}`]: string | number
      
      marginBottom?: string | number
      marginTop?: string | number
      marginLeft?: string | number
      marginRight?: string | number
      
      paddingBottom?: string | number
      paddingTop?: string | number
      paddingLeft?: string | number
      paddingRight?: string | number
      
      fontSize?: string | number
      fontWeight?: string | number
      fontFamily?: string
      lineHeight?: string | number
      
      gridTemplateColumns?: string
      gridTemplateRows?: string
      gridTemplateAreas?: string
      gridColumn?: string | number
      gridRow?: string | number
      gridArea?: string
      gap?: string | number
      
      justifyContent?: string
      alignItems?: string
      alignContent?: string
      justifyItems?: string
      placeContent?: string
      placeItems?: string
      
      display?: string
      position?: string
      top?: string | number
      right?: string | number
      bottom?: string | number
      left?: string | number
      zIndex?: string | number
      
      width?: string | number
      height?: string | number
      maxWidth?: string | number
      maxHeight?: string | number
      minWidth?: string | number
      minHeight?: string | number
      
      color?: string
      backgroundColor?: string
      background?: string
      opacity?: number
      
      border?: string
      borderWidth?: string | number
      borderStyle?: string
      borderColor?: string
      borderRadius?: string | number
      borderTop?: string
      borderRight?: string
      borderBottom?: string
      borderLeft?: string
      
      boxShadow?: string
      textShadow?: string
      
      transform?: string
      transition?: string
      animation?: string
      
      cursor?: string
      pointerEvents?: string
      userSelect?: string
      
      overflow?: string
      overflowX?: string
      overflowY?: string
      
      visibility?: string
      clipPath?: string
      
      filter?: string
      backdropFilter?: string
      
      flex?: string | number
      flexDirection?: string
      flexWrap?: string
      flexGrow?: string | number
      flexShrink?: string | number
      flexBasis?: string | number
      
      textAlign?: string
      textDecoration?: string
      textTransform?: string
      letterSpacing?: string | number
      wordSpacing?: string | number
      whiteSpace?: string
      wordBreak?: string
      textOverflow?: string
    }
  }
}

export {}
