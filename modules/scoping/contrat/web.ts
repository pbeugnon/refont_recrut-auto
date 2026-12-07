// The front contrat of scoping: the components and hooks that the other fronts may mount. Reserved
// to the fronts (an api never imports it). Adding a name is a change of contrat: the owner of
// scoping reviews it.

export { AssistantReply, Composer, Greeting, UserBubble } from "../web/composants/chat/Chat";
