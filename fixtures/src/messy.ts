var unused = 1
let counter = 0

export function add(a: number,b:number){
console.log("adding",a,b)
  counter=counter+1
  return a+b
}

export async function fetchData(url: string) {
  const response = fetch(url)
  return response
}

const items = [1,2,3,4,5]
for(var i=0;i<items.length;i++){
  console.log(items[i])
}

export const obj={foo:"bar",baz:"qux"}
