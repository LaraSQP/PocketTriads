// ============================================================
// Chord progressions  Reading the text, the panel, following the beat
// ============================================================

// Semitones above the key for each Roman numeral
const ROMAN_STEPS = { i: 0, ii: 2, iii: 4, iv: 5, v: 7, vi: 9, vii: 11 };

const MAX_BARS = 128;    // stops a typo such as x1000 from filling the page

// Which shape note sounds on each of the four beats: root, third, fifth, third
const WALK = [ 0, 1, 2, 1 ];

// What is typed in the box and what is saved
let progressionText   = '';
let savedProgressions = [];    // each one is { name, text }
let currentIndex      = -1;    // highlighted row in the list, -1 means none
let seenPresets       = [];    // shipped names this browser has already been given
let progressionStart  = null;  // where the arrow keys put the first shape
let previewIndex      = -1;    // chord outlined with Shift and the arrows, -1 means none
let isLooping         = true;
let isSounding        = false;    // true when the page plays the chord notes

// What is playing, both stay null while the progression is not being followed
let playPlan     = null;  // { chords, totalBars }
let playingChord = null;  // the chord on the neck, { root, third, start, next }
let playingIndex = -1;    // which chord box is current
let playingBar   = -1;    // bar inside that chord, -1 during the count-in

// ---------- Reading the text ----------

// One chord without its bar count, returns null when it cannot be read
function ReadChord( word )
{
	// A letter from A to G, then maybe a sharp or flat, then maybe m for minor
	const letter = word.match( /^([A-Ga-g])(#|♯|b|♭)?(m|min|maj)?$/ );

	if( letter !== null )
	{
		const [, name, accidental = '', quality = '' ] = letter;

		const isSharp = ( accidental === '#' ) || ( accidental === '♯' );
		const shift   = ( isSharp === true ) ? 1 : ( accidental !== '' ) ? -1 : 0;
		const isMinor = ( quality === 'm' ) || ( quality === 'min' );
		const sign    = ( isSharp === true ) ? '♯' : ( accidental !== '' ) ? '♭' : '';

		return {
			root  : ( LETTER_NOTES[ name.toLowerCase() ] + shift + 12 ) % 12,
			third : ( isMinor === true ) ? MINOR_THIRD : MAJOR_THIRD,
			label : name.toUpperCase() + sign + ( ( isMinor === true ) ? 'm' : '' ),
		};
	}

	// A Roman numeral counts from the selected key, upper case is major and lower case is minor
	const roman   = word.toLowerCase();
	const isUpper = word === word.toUpperCase();

	if( ( Object.hasOwn( ROMAN_STEPS, roman ) === true ) && ( ( isUpper === true ) || ( word === roman ) ) )
	{
		const root  = ( rootNote + ROMAN_STEPS[ roman ] ) % 12;
		const third = ( isUpper === true ) ? MAJOR_THIRD : MINOR_THIRD;

		return { root, third, label: noteNames[ root ] + ( ( isUpper === true ) ? '' : 'm' ), isRoman: true };
	}

	return null;
}

// Reads a whole progression such as Cx2 Fx3 or 2xC 3xF
// Returns the chords that could be read and the words that could not
function ReadProgression( text )
{
	const joined = text
		.replace( /\s+[x×]\s*(?=\d)/gi, 'x' )                         // C x 2 becomes Cx2
		.replace( /(^|[\s,])(\d+)\s*[x×]\s*(?=[^\s,])/gi, '$1$2x' );  // 2 x C becomes 2xC

	const chords = [];
	const errors = [];

	for( const word of joined.split( /[\s,]+/ ).filter( Boolean ) )
	{
		let name = word;
		let bars = 1;

		const countAfter  = word.match( /^(.+?)[x×](\d+)$/i );
		const countBefore = word.match( /^(\d+)[x×](.+)$/i );

		if( countAfter !== null )
		{
			name = countAfter[ 1 ];
			bars = Number( countAfter[ 2 ] );
		}
		else if( countBefore !== null )
		{
			name = countBefore[ 2 ];
			bars = Number( countBefore[ 1 ] );
		}

		const chord = ReadChord( name );

		if( ( chord !== null ) && ( bars >= 1 ) && ( bars <= MAX_BARS ) )
		{
			chords.push( { ...chord, bars } );
		}
		else
		{
			errors.push( word );
		}
	}

	return { chords, errors, totalBars: chords.reduce( ( sum, chord ) => sum + chord.bars, 0 ) };
}

// True when the selected key makes a difference in the chords view
function UsesKey()
{
	const { chords, errors } = ReadProgression( progressionText );

	return ( chords.length === 0 ) || ( errors.length > 0 ) || ( chords.some( chord => chord.isRoman ) === true );
}

// ---------- Choosing shapes ----------

// Every place where a shape for this chord fits
function ShapeStartsFor( root, third )
{
	const starts = [];

	for( let fret = 0; fret <= LAST_FRET; fret++ )
	{
		for( let string = 0; string < 4; string++ )
		{
			if( ( NoteAt( string, fret ) === root ) && ( FindShape( { string, fret }, third ) !== null ) )
			{
				starts.push( { string, fret } );
			}
		}
	}

	return starts;
}

// Gives each chord the shape closest to the one before it, so the hand moves as little as possible
function ChooseShapes( chords )
{
	let previous = progressionStart ?? shapeStart;

	return chords.map( chord =>
	{
		// Frets count far more than strings, moving along the neck is the bigger jump
		const Distance = ( start ) =>
			Math.abs( start.fret - previous.fret ) * 10 + Math.abs( start.string - previous.string );

		const starts = ShapeStartsFor( chord.root, chord.third );

		previous = starts.reduce( ( best, start ) => ( Distance( start ) < Distance( best ) ) ? start : best );

		return { ...chord, start: previous };
	} );
}

// ---------- Following the beat ----------

// The first chord with its shape, and the chord being previewed as the next one
// Returns null when the text cannot be played
function FirstChord()
{
	const { chords, errors } = ReadProgression( progressionText );

	if( ( chords.length === 0 ) || ( errors.length > 0 ) )
	{
		return null;
	}

	const shapes = ChooseShapes( chords );

	// The first chord is already on the neck, so it needs no outline
	return { ...shapes[ 0 ], next: ( previewIndex > 0 ) ? shapes[ previewIndex ] : null };
}

// Steps through the chords while stopped, the first chord stays on the neck
function StepPreview( direction )
{
	const { chords, errors } = ReadProgression( progressionText );

	if( ( playPlan !== null ) || ( chords.length === 0 ) || ( errors.length > 0 ) )
	{
		return;
	}

	const from = Math.max( previewIndex, 0 );

	previewIndex = ( from + direction + chords.length ) % chords.length;

	DrawNeck();
	RenderChordBoxes();
}

// A click on a chord box, only while the progression is not playing
function ClickChordBox( index )
{
	if( playPlan !== null )
	{
		return;
	}

	previewIndex = ( previewIndex === index ) ? -1 : index;

	DrawNeck();
	RenderChordBoxes();
}

// Called when the drums start, returns false when there is no progression to follow
function StartProgression()
{
	const { chords, errors, totalBars } = ReadProgression( progressionText );

	if( ( view !== 'chords' ) || ( chords.length === 0 ) || ( errors.length > 0 ) || ( totalBars > MAX_BARS ) )
	{
		return false;
	}

	previewIndex = -1;

	playPlan = { chords: ChooseShapes( chords ), totalBars };

	ShowPlayingChord( 0, -1 );

	return true;
}

// Called when the drums stop, puts the neck back on the selected chord
function StopProgression()
{
	document.getElementById( 'count-in' ).hidden = true;

	if( playPlan === null )
	{
		return;
	}

	playPlan     = null;
	playingChord = null;
	playingIndex = -1;
	playingBar   = -1;

	DrawNeck();
	RenderChordBoxes();
}

// Puts one chord of the progression on the neck, with the following one as a faint hint
function ShowPlayingChord( index, bar )
{
	const { chords } = playPlan;
	const chord      = chords[ index ];

	const isLast = index === chords.length - 1;
	const after  = ( ( isLast === true ) && ( isLooping === false ) ) ? null : chords[ ( index + 1 ) % chords.length ];

	// No hint when the next shape is the one already shown
	const isSame = ( after !== null ) && ( after.root === chord.root ) && ( after.third === chord.third ) &&
		( after.start.string === chord.start.string ) && ( after.start.fret === chord.start.fret );

	playingIndex = index;
	playingBar   = bar;
	playingChord = { ...chord, next: ( isSame === true ) ? null : after };

	DrawNeck();
	RenderChordBoxes();
}

// Finds which chord a bar belongs to, and how far into that chord it is
function PlaceInPlan( bar )
{
	let barInChord = bar % playPlan.totalBars;
	let index      = 0;

	while( barInChord >= playPlan.chords[ index ].bars )
	{
		barInChord -= playPlan.chords[ index ].bars;
		index++;
	}

	return { index, barInChord };
}

// Books the note for this step and returns its place on the neck, or null when there is none
function WalkNote( step, bar, time )
{
	// One note per beat, and nothing during the count-in
	if( ( playPlan === null ) || ( isSounding === false ) || ( bar < 0 ) || ( step % 4 !== 0 ) )
	{
		return null;
	}

	const chord    = playPlan.chords[ PlaceInPlan( bar ).index ];
	const position = FindShape( chord.start, chord.third )[ WALK[ step / 4 ] ];
	const beat     = 60 / bpm;

	// Each note fades out just before the next beat
	PlayNote( PitchAt( position.string, position.fret ), time, Math.min( 1.4, beat * 0.95 ), walkOutput );
	return position;
}

// Called for every step that is heard, bar -1 is the count-in
function FollowProgression( step, bar )
{
	if( playPlan === null )
	{
		return;
	}

	const overlay = document.getElementById( 'count-in' );

	overlay.hidden = bar >= 0;

	if( bar < 0 )
	{
		overlay.textContent = 4 - Math.floor( step / 4 );    // one number for each beat
		return;
	}

	// Only the first step of a bar can change the chord
	if( step !== 0 )
	{
		return;
	}

	const { index, barInChord } = PlaceInPlan( bar );
	ShowPlayingChord( index, barInChord );
}

// ---------- The panel ----------

// A short helper for building elements
function MakeElement( tag, className, text )
{
	const element = document.createElement( tag );

	element.className = className;

	// textContent never runs anything, which matters for names loaded from a file
	element.textContent = text ?? '';

	return element;
}

// The row of chord boxes under the text box, also used for messages
function RenderChordBoxes()
{
	const area                          = document.getElementById( 'chord-boxes' );
	const { chords, errors, totalBars } = ReadProgression( progressionText );

	area.replaceChildren();

	let message = '';

	if( errors.length > 0 )
	{
		message = `Cannot read: ${ errors.join( ', ' ) }`;
	}
	else if( chords.length === 0 )
	{
		message = 'Type chords such as Cx2 Fx3 Gx2 Cx2 and press Enter';
	}
	else if( totalBars > MAX_BARS )
	{
		message = `That is ${ totalBars } bars, the limit is ${ MAX_BARS }`;
	}

	if( message !== '' )
	{
		area.appendChild( MakeElement( 'span', ( errors.length > 0 ) ? 'message error' : 'message', message ) );

		return;
	}

	chords.forEach( ( chord, index ) =>
	{
		const isCurrent = index === playingIndex;
		const box       = MakeElement( 'div', 'chord-box' );

		box.title = `${ chord.label }, ${ chord.bars } ${ ( chord.bars === 1 ) ? 'bar' : 'bars' }`;

		// While stopped a click shows the chord faintly on the neck, a second click hides it
		if( playPlan === null )
		{
			box.classList.add( 'clickable' );
			box.addEventListener( 'click', () => ClickChordBox( index ) );
		}

		if( isCurrent === true )
		{
			box.classList.add( 'current' );
		}
		else if( ( playingChord !== null ) && ( playingChord.next !== null ) && ( index === ( playingIndex + 1 ) % chords.length ) )
		{
			box.classList.add( 'next' );
		}
		else if( ( playPlan === null ) && ( index === previewIndex ) )
		{
			box.classList.add( 'next' );
		}

		box.appendChild( MakeElement( 'strong', '', chord.label ) );

		// One small mark per bar, long chords get numbers instead
		const marks = MakeElement( 'span', 'bar-marks' );

		if( chord.bars > 8 )
		{
			marks.textContent = ( isCurrent === true ) ? `${ playingBar + 1 } of ${ chord.bars }` : `${ chord.bars } bars`;
		}
		else
		{
			for( let bar = 0; bar < chord.bars; bar++ )
			{
				marks.appendChild( MakeElement( 'i', ( ( isCurrent === true ) && ( bar <= playingBar ) ) ? 'done' : '' ) );
			}
		}

		box.appendChild( marks );
		area.appendChild( box );
	} );

	const current = area.querySelector( '.current' ) ?? area.querySelector( '.next' );

	area.scrollLeft = ( current !== null ) ? current.offsetLeft - ( area.clientWidth - current.offsetWidth ) / 2 : 0;
}

// Alphabetical order by name, numbers count as numbers so 2 comes before 10
function CompareNames( first, second )
{
	return first.name.localeCompare( second.name, undefined, { numeric: true } );
}

// The list of saved progressions
function RenderProgressionList()
{
	const list     = document.getElementById( 'progression-list' );
	const scrolled = list.scrollTop;    // kept so the list does not jump back to the top

	list.replaceChildren();

	if( savedProgressions.length === 0 )
	{
		list.appendChild( MakeElement( 'span', 'message', 'Saved progressions appear here' ) );
		return;
	}

	// Sorted for display only, each row keeps its place in the saved list
	const sorted = savedProgressions
		.map( ( progression, index ) => ( { ...progression, index } ) )
		.sort( CompareNames );

	sorted.forEach( ( { name, text, index } ) =>
	{
		const isCurrent = index === currentIndex;
		const row       = MakeElement( 'div', 'progression-row' );

		row.tabIndex = 0;
		row.title    = `${ name }: ${ text }`;
		row.setAttribute( 'role',          'option' );
		row.setAttribute( 'aria-selected', isCurrent );

		const { totalBars } = ReadProgression( text );

		row.append(
			MakeElement( 'span', 'row-name', name ),
			MakeElement( 'span', 'row-text', text ),
			MakeElement( 'span', 'row-bars', `${ totalBars } ${ ( totalBars === 1 ) ? 'bar' : 'bars' }` ),
			MakeRowButton( 'edit', 'Rename', () => RenameProgression( index ) ),
			MakeRowButton( 'trash', 'Delete', () => DeleteProgression( index ) )
		);

		row.addEventListener( 'click', () => SelectProgression( index ) );

		row.addEventListener( 'keydown', ( event ) =>
		{
			if( ( event.key === 'Enter' ) && ( event.target === row ) )
			{
				SelectProgression( index );
			}
		} );

		list.appendChild( row );
	} );

	list.scrollTop = scrolled;
	list.querySelector( '[aria-selected="true"]' )?.scrollIntoView( { block: 'nearest' } );
}

// A small icon button inside a row
function MakeRowButton( icon, label, Action )
{
	const button = MakeElement( 'button', 'row-button' );

	button.title     = label;
	button.innerHTML = IconHtml( icon );
	button.setAttribute( 'aria-label', label );

	button.addEventListener( 'click', ( event ) =>
	{
		event.stopPropagation();    // otherwise the row is clicked too
		Action();
	} );

	return button;
}

// ---------- Changing the list ----------

// Replaces what is in the text box, which also stops a progression that is playing
function SetProgressionText( text )
{
	if( playPlan !== null )
	{
		TogglePlay();
	}

	previewIndex    = -1;
	progressionText = text;

	document.getElementById( 'progression-input' ).value = text;

	RenderChordBoxes();
	DrawNeck();
}

function SelectProgression( index )
{
	currentIndex = index;

	SetProgressionText( savedProgressions[ index ].text );
	RenderProgressionList();
}

// Selects the row above (-1) or below (1), in the order the list shows them
function StepProgressionList( direction )
{
	if( savedProgressions.length === 0 )
	{
		return;
	}

	const order = savedProgressions
		.map( ( progression, index ) => ( { ...progression, index } ) )
		.sort( CompareNames )
		.map( ( progression ) => progression.index );

	const at = order.indexOf( currentIndex );

	// With nothing selected, down picks the first row and up picks the last
	const next = ( at < 0 )
				 ? ( ( direction > 0 ) ? 0 : order.length - 1 )
				 : ( at + direction + order.length ) % order.length;

	SelectProgression( order[ next ] );
}

// Adds (2), (3) and so on until no saved progression has that name
function UniqueName( name )
{
	let candidate = name;

	for( let number = 2; savedProgressions.some( saved => saved.name === candidate ) === true; number++ )
	{
		candidate = `${ name } (${ number })`;
	}

	return candidate;
}

// Updates the highlighted progression, or asks for a name and adds a new one
function SaveProgression()
{
	const { chords, errors, totalBars } = ReadProgression( progressionText );

	// The box area already explains what is wrong
	if( ( chords.length === 0 ) || ( errors.length > 0 ) || ( totalBars > MAX_BARS ) )
	{
		RenderChordBoxes();
		document.getElementById( 'progression-input' ).focus();

		return;
	}

	if( currentIndex >= 0 )
	{
		if( savedProgressions[ currentIndex ].text === progressionText )
		{
			return;
		}

		savedProgressions[ currentIndex ].text = progressionText;
	}
	else
	{
		const name = prompt( 'Name this progression', `Progression ${ savedProgressions.length + 1 }` )?.trim();

		if( ( name === undefined ) || ( name === '' ) )
		{
			return;
		}

		savedProgressions.push( { name: UniqueName( name.slice( 0, 60 ) ), text: progressionText } );
		currentIndex = savedProgressions.length - 1;
	}

	RenderProgressionList();
	MarkChanged();
}

function RenameProgression( index )
{
	const old  = savedProgressions[ index ].name;
	const name = prompt( 'New name', old )?.trim().slice( 0, 60 );

	if( ( name === undefined ) || ( name === '' ) || ( name === old ) )
	{
		return;
	}

	savedProgressions[ index ].name = UniqueName( name );

	RenderProgressionList();
	MarkChanged();
}

function DeleteProgression( index )
{
	if( confirm( `Delete "${ savedProgressions[ index ].name }"? This cannot be undone` ) === false )
	{
		return;
	}

	savedProgressions.splice( index, 1 );

	if( index === currentIndex )
	{
		currentIndex = -1;

		SetProgressionText( '' );
	}
	else if( index < currentIndex )
	{
		currentIndex--;    // the rows below moved up one place
	}

	RenderProgressionList();
	MarkChanged();
}

// Adds the shipped progressions this browser has not had yet, so deleted ones stay deleted
function AddPresets()
{
	for( const { name, text } of PRESETS )
	{
		if( seenPresets.includes( name ) === true )
		{
			continue;
		}

		seenPresets.push( name );

		if( savedProgressions.some( saved => saved.text === text ) === false )
		{
			savedProgressions.push( { name: UniqueName( name ), text } );
		}
	}
}

function ShowLoopButton()
{
	document.getElementById( 'loop-button' ).setAttribute( 'aria-pressed', isLooping );
}

function ShowSoundButton()
{
	document.getElementById( 'sound-button' ).setAttribute( 'aria-pressed', isSounding );
}

// The two sliders that appear over the speaker button
function ConnectMixer()
{
	OnClick( 'sound-button', ToggleSound );

	for( const id of [ 'note-volume', 'drum-volume' ] )
	{
		const slider = document.getElementById( id );

		slider.addEventListener( 'input', () =>
		{
			noteVolume = Number( document.getElementById( 'note-volume' ).value );
			drumVolume = Number( document.getElementById( 'drum-volume' ).value );

			ApplyVolumes();
		} );

		slider.addEventListener( 'change', MarkChanged );

		// Lets go of the slider, so the arrow keys move the shape again
		slider.addEventListener( 'pointerup', () => slider.blur() );
	}
}

// Turns the playing of the chord notes on or off
function ToggleSound()
{
	isSounding = ( isSounding === false );

	ShowSoundButton();
	SaveSettings();
}

function ConnectProgressionControls()
{
	const input = document.getElementById( 'progression-input' );

	// Reads the box again, only when the text is different
	const ApplyText = () =>
	{
		if( input.value !== progressionText )
		{
			SetProgressionText( input.value );
		}
	};

	// change fires when the box is left after typing
	input.addEventListener( 'change', ApplyText );

	input.addEventListener( 'keydown', ( event ) =>
	{
		// Enter leaves the box, so the space bar plays again
		if( event.key === 'Enter' )
		{
			ApplyText();
			input.blur();
		}
	} );

	OnClick( 'loop-button', () =>
	{
		isLooping = ( isLooping === false );

		ShowLoopButton();

		// The faint hint depends on looping, so it is worked out again
		if( playPlan !== null )
		{
			ShowPlayingChord( playingIndex, playingBar );
		}

		SaveSettings();
	} );

	OnClick( 'new-button', () =>
	{
		currentIndex = -1;

		SetProgressionText( '' );
		RenderProgressionList();
		input.focus();
	} );

	OnClick( 'save-button', SaveProgression );
}
