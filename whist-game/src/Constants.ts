export interface callsGetRequest {
    roundno: number
    player1?: number
    player2?: number 
    player3?: number 
    player4?: number 
    player5?: number 
    player6?: number
}

export interface user {
    id?: number
    username: string
}
export interface tricksGetRequest {
    roundno: number
    player1?: number
    player2?: number
    player3?: number
    player4?: number
    player5?: number
    player6?: number
}

export interface scoresGetRequest {
    // the server names the round `roundno` in every GET answer (calls, tricks, scores, dealer)
    roundno: number
    player1?: number
    player2?: number
    player3?: number
    player4?: number
    player5?: number
    player6?: number
}
export interface dealerGetRequest {
    roundno: number
    cards: number
    dealerplayer: string
}


